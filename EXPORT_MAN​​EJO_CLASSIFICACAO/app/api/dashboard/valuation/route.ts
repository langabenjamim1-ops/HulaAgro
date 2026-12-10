export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { failure, getAdmin, lossTotals, toNumber, withStats } from '@/lib/batches/server'

type Row = Record<string, unknown>
type PriceKey = 'egg_price' | 'broiler_price_kg' | 'layer_bird_value'
type BirdType = 'layers' | 'broilers' | 'breeders'

const TYPES: BirdType[] = ['layers', 'broilers', 'breeders']
const PRICE_FIELDS: { key: PriceKey; label: string }[] = [
  { key: 'egg_price', label: 'Preço do ovo' },
  { key: 'broiler_price_kg', label: 'Preço do kg de frango de corte' },
  { key: 'layer_bird_value', label: 'Valor da galinha' },
]
const CATEGORY_LABELS: Record<string, string> = {
  feed: 'Ração', health: 'Saúde', operational: 'Operacional', personnel: 'Pessoal', utilities: 'Serviços', other: 'Outros',
}
const MISSING_TABLE = 'Falta criar a tabela de preços. Execute o ficheiro 05_farm_prices.sql no Supabase (SQL Editor) e tente de novo.'

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : 0 }
const round2 = (value: number) => Math.round(value * 100) / 100
const tableMissing = (error: { code?: string; message: string }) => error.code === '42P01' || error.code === 'PGRST205' || /farm_prices/.test(error.message)

// Datas em Maputo (UTC+2), para o "hoje" do servidor coincidir com o do utilizador.
const todayMaputo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const dayOf = (value: unknown) => String(value || '').slice(0, 10)
const span = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 366

/** Período pedido: from/to (máx. 366 dias, nunca depois de hoje) ou, em alternativa, "days". */
function resolveRange(params: URLSearchParams, today: string) {
  const f = params.get('from'), t = params.get('to')
  if (f && t && ISO_DATE.test(f) && ISO_DATE.test(t) && !Number.isNaN(Date.parse(f)) && !Number.isNaN(Date.parse(t))) {
    const to = t > today ? today : t
    let from = f > to ? to : f
    if (span(from, to) > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1))
    return { from, to }
  }
  const d = Number(params.get('days'))
  const days = Number.isInteger(d) && d >= 1 && d <= MAX_DAYS ? d : 30
  return { from: addDays(today, -(days - 1)), to: today }
}

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>

/** Lê todas as páginas (o Supabase devolve no máximo 1000 linhas por pedido). */
async function fetchAll(name: string, build: (from: number, to: number) => Page): Promise<Row[]> {
  const rows: Row[] = []
  for (let page = 0; page < 20; page++) {
    const { data, error } = await build(page * 1000, page * 1000 + 999)
    if (error) { console.error(`GET /api/dashboard/valuation: ${name} falhou:`, error.message); break }
    const chunk = (data ?? []) as Row[]
    rows.push(...chunk)
    if (chunk.length < 1000) break
  }
  return rows
}

type Segment = {
  batches: number
  costTotal: number
  costByCat: Map<string, number>
  costDaily: number[]
  gainDaily: number[]
  lossDaily: number[]
  eggsCollected: number; eggsBroken: number
  birdsDead: number; birdsCulled: number; birdsUnvalued: number
  weightGainKg: number; weightGainBatches: number; weightGainMissing: number
  gainEggs: number; gainWeight: number; lossBirds: number; lossEggs: number
  missingGains: Set<PriceKey>; missingLosses: Set<PriceKey>
}

const emptySegment = (size: number): Segment => ({
  batches: 0, costTotal: 0, costByCat: new Map(), costDaily: Array(size).fill(0), gainDaily: Array(size).fill(0), lossDaily: Array(size).fill(0),
  eggsCollected: 0, eggsBroken: 0, birdsDead: 0, birdsCulled: 0, birdsUnvalued: 0,
  weightGainKg: 0, weightGainBatches: 0, weightGainMissing: 0,
  gainEggs: 0, gainWeight: 0, lossBirds: 0, lossEggs: 0, missingGains: new Set(), missingLosses: new Set(),
})

const categories = (map: Map<string, number>) => [...map.entries()].map(([name, value]) => ({ name, value: round2(value) })).filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
const series = (values: number[]) => values.map(round2)

function addCost(target: { costTotal: number; costByCat: Map<string, number>; costDaily: number[] }, category: string, amount: number, index: number) {
  target.costTotal += amount
  target.costByCat.set(category, (target.costByCat.get(category) || 0) + amount)
  target.costDaily[index] += amount
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()
    const params = request.nextUrl.searchParams
    const { from, to } = resolveRange(params, todayMaputo())
    const length = span(from, to)
    const wantCompare = params.get('compare') === '1'
    const prevTo = addDays(from, -1)
    const prevFrom = addDays(prevTo, -(length - 1))
    const fetchFrom = wantCompare ? prevFrom : from
    const batchParam = params.get('batch')
    const batchFilter = batchParam && /^[0-9a-f-]{36}$/i.test(batchParam) ? batchParam : null

    // Lotes (com o custo por ave, se existir). Se a coluna unit_cost não existir, repete sem ela.
    let batchRows = await fetchAll('lotes', (a, b) => admin.from('batches').select('id,batch_code,bird_type,birds_count,unit_cost,status').eq('farm_id', farmId).range(a, b))
    if (batchRows.length === 0) batchRows = await fetchAll('lotes (sem custo)', (a, b) => admin.from('batches').select('id,batch_code,bird_type,birds_count,status').eq('farm_id', farmId).range(a, b))
    const totals = await lossTotals(admin, batchRows.map((row) => String(row.id)))

    type Batch = { id: string; type: BirdType | null; alive: number; unitCost: number | null; active: boolean; weights: { date: string; g: number }[] }
    const batches = new Map<string, Batch>()
    for (const row of batchRows) {
      const id = String(row.id)
      const stats = withStats({ id, birds_count: num(row.birds_count) }, totals[id])
      const type = TYPES.includes(row.bird_type as BirdType) ? (row.bird_type as BirdType) : null
      const unitCost = num(row.unit_cost)
      batches.set(id, { id, type, alive: stats.alive_count, unitCost: unitCost > 0 ? unitCost : null, active: row.status === 'active', weights: [] })
    }
    const scoped = (batch: Batch) => !batchFilter || batch.id === batchFilter
    const inScope = (row: Row) => !batchFilter || String(row.batch_id) === batchFilter
    const broilerIds = [...batches.values()].filter((batch) => batch.type === 'broilers' && scoped(batch)).map((batch) => batch.id)

    const [production, losses, legacy, costs, weights, prodWeights, pricesRes] = await Promise.all([
      fetchAll('produção', (a, b) => admin.from('production_records').select('batch_id,record_date,eggs_produced,eggs_broken,mortality_count').eq('farm_id', farmId).gte('record_date', fetchFrom).lte('record_date', to).range(a, b)),
      fetchAll('baixas', (a, b) => admin.from('batch_losses').select('batch_id,loss_date,quantity,loss_type').eq('farm_id', farmId).gte('loss_date', fetchFrom).lte('loss_date', to).range(a, b)),
      fetchAll('gestão diária', (a, b) => admin.from('daily_management_records').select('batch_id,record_date,mortality_count').eq('farm_id', farmId).is('batch_loss_id', null).gt('mortality_count', 0).gte('record_date', fetchFrom).lte('record_date', to).range(a, b)),
      fetchAll('custos', (a, b) => admin.from('cost_records').select('batch_id,record_date,amount,cost_type').eq('farm_id', farmId).gte('record_date', fetchFrom).lte('record_date', to).range(a, b)),
      broilerIds.length
        ? fetchAll('pesagens', (a, b) => admin.from('daily_management_records').select('batch_id,record_date,average_weight_grams').eq('farm_id', farmId).in('batch_id', broilerIds).not('average_weight_grams', 'is', null).lte('record_date', to).order('record_date', { ascending: true }).range(a, b))
        : Promise.resolve([] as Row[]),
      // Pesagens registadas em Produção → Frangos de corte (production_records). Antes só se lia o manejo diário, e o painel ignorava estas pesagens.
      broilerIds.length
        ? fetchAll('pesagens da produção', (a, b) => admin.from('production_records').select('batch_id,record_date,average_weight').eq('farm_id', farmId).in('batch_id', broilerIds).not('average_weight', 'is', null).lte('record_date', to).order('record_date', { ascending: true }).range(a, b))
        : Promise.resolve([] as Row[]),
      admin.from('farm_prices').select('egg_price,broiler_price_kg,layer_bird_value').eq('farm_id', farmId).maybeSingle(),
    ])

    let pricesTableMissing = false
    if (pricesRes.error) { console.error('GET /api/dashboard/valuation: preços:', pricesRes.error.message); pricesTableMissing = tableMissing(pricesRes.error) }
    const stored = (pricesRes.data ?? {}) as Row
    const prices = Object.fromEntries(PRICE_FIELDS.map(({ key }) => { const v = toNumber(stored[key]); return [key, v !== null && v > 0 ? v : null] })) as Record<PriceKey, number | null>

    // Pesagens da produção prevalecem; as do manejo diário só entram nos dias em que a produção não tem pesagem (como nos indicadores do lote).
    const weighedOn = new Set<string>()
    for (const row of prodWeights) {
      const batch = batches.get(String(row.batch_id))
      const grams = num(row.average_weight)
      if (!batch || grams <= 0) continue
      batch.weights.push({ date: dayOf(row.record_date), g: grams })
      weighedOn.add(`${batch.id}|${dayOf(row.record_date)}`)
    }
    for (const row of weights) {
      const batch = batches.get(String(row.batch_id))
      const grams = num(row.average_weight_grams)
      if (batch && grams > 0 && !weighedOn.has(`${batch.id}|${dayOf(row.record_date)}`)) batch.weights.push({ date: dayOf(row.record_date), g: grams })
    }
    for (const batch of batches.values()) if (batch.weights.length > 1) batch.weights.sort((x, y) => x.date.localeCompare(y.date))
    const lastWeightG = (batch: Batch) => batch.weights.length ? batch.weights[batch.weights.length - 1].g : null

    /** Calcula ganhos, perdas e custos de um período, a partir dos registos já lidos. */
    const compute = (range: { from: string; to: string }) => {
      const size = span(range.from, range.to)
      const dates = Array.from({ length: size }, (_, index) => addDays(range.from, index))
      const dateIndex = new Map(dates.map((date, index) => [date, index]))
      const segments: Record<BirdType, Segment> = { layers: emptySegment(size), broilers: emptySegment(size), breeders: emptySegment(size) }
      for (const batch of batches.values()) if (batch.type && scoped(batch)) segments[batch.type].batches += 1
      const unassigned = emptySegment(size)

      // Custos: por lote (segmento do tipo de ave) ou sem lote. Com um lote escolhido, só entram os dele.
      for (const row of costs) {
        const index = dateIndex.get(dayOf(row.record_date))
        const amount = num(row.amount)
        if (index === undefined || amount <= 0 || !inScope(row)) continue
        const raw = String(row.cost_type || 'other')
        const category = CATEGORY_LABELS[raw] || (raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Outros')
        const batch = row.batch_id ? batches.get(String(row.batch_id)) : undefined
        addCost(batch?.type ? segments[batch.type] : unassigned, category, amount, index)
      }

      // Registos por lote e dia. A mortalidade pode estar na produção e nas baixas: usa-se o maior valor (não a soma).
      type Day = { batch: Batch; index: number; eggs: number; broken: number; prodDead: number; lossDead: number; culled: number }
      const perDay = new Map<string, Day>()
      const dayEntry = (batchId: unknown, date: unknown) => {
        const batch = batches.get(String(batchId))
        const index = dateIndex.get(dayOf(date))
        if (!batch || !batch.type || index === undefined || !scoped(batch)) return null
        const key = `${batch.id}|${index}`
        let entry = perDay.get(key)
        if (!entry) { entry = { batch, index, eggs: 0, broken: 0, prodDead: 0, lossDead: 0, culled: 0 }; perDay.set(key, entry) }
        return entry
      }
      for (const row of production) { const e = dayEntry(row.batch_id, row.record_date); if (e) { e.eggs += num(row.eggs_produced); e.broken += num(row.eggs_broken); e.prodDead += num(row.mortality_count) } }
      for (const row of losses) { const e = dayEntry(row.batch_id, row.loss_date); if (e) { if (row.loss_type === 'culled') e.culled += num(row.quantity); else e.lossDead += num(row.quantity) } }
      for (const row of legacy) { const e = dayEntry(row.batch_id, row.record_date); if (e) e.lossDead += num(row.mortality_count) }

      // Valor de uma ave perdida: poedeiras/reprodutoras = custo por ave do lote, ou o valor da galinha; corte = peso atual × preço/kg, ou o custo por ave do lote.
      const birdValue = (batch: Batch, seg: Segment) => {
        if (batch.type === 'broilers') {
          const grams = lastWeightG(batch)
          if (grams && prices.broiler_price_kg) return (grams / 1000) * prices.broiler_price_kg
          if (batch.unitCost) return batch.unitCost
          if (grams && !prices.broiler_price_kg) seg.missingLosses.add('broiler_price_kg')
          return null
        }
        if (batch.unitCost) return batch.unitCost
        if (prices.layer_bird_value) return prices.layer_bird_value
        seg.missingLosses.add('layer_bird_value')
        return null
      }

      for (const entry of perDay.values()) {
        const { batch, index } = entry
        const seg = segments[batch.type as BirdType]
        if (batch.type !== 'broilers' && entry.eggs > 0) {
          const good = Math.max(0, entry.eggs - entry.broken)
          seg.eggsCollected += entry.eggs
          seg.eggsBroken += entry.broken
          if (prices.egg_price) {
            const gain = good * prices.egg_price
            const loss = entry.broken * prices.egg_price
            seg.gainEggs += gain; seg.gainDaily[index] += gain
            seg.lossEggs += loss; seg.lossDaily[index] += loss
          } else {
            seg.missingGains.add('egg_price')
            if (entry.broken > 0) seg.missingLosses.add('egg_price')
          }
        }
        const dead = Math.max(entry.prodDead, entry.lossDead)
        const gone = dead + entry.culled
        if (gone > 0) {
          seg.birdsDead += dead
          seg.birdsCulled += entry.culled
          const value = birdValue(batch, seg)
          if (value === null) seg.birdsUnvalued += gone
          else { seg.lossBirds += gone * value; seg.lossDaily[index] += gone * value }
        }
      }

      // Corte: ganho de peso = (última pesagem do período − pesagem de partida) × aves vivas. A partida é a última pesagem até ao início do período, ou a primeira dentro dele.
      for (const batch of batches.values()) {
        if (batch.type !== 'broilers' || !scoped(batch)) continue
        const seg = segments.broilers
        const base = [...batch.weights].reverse().find((w) => w.date <= range.from) ?? batch.weights.find((w) => w.date > range.from && w.date <= range.to)
        const end = [...batch.weights].reverse().find((w) => w.date >= range.from && w.date <= range.to)
        if (!base || !end || end.date <= base.date) { if (batch.active || batch.weights.length) seg.weightGainMissing += 1; continue }
        const gainKg = (Math.max(0, end.g - base.g) / 1000) * batch.alive
        seg.weightGainBatches += 1
        seg.weightGainKg += gainKg
        if (gainKg > 0) {
          if (prices.broiler_price_kg) {
            const value = gainKg * prices.broiler_price_kg
            seg.gainWeight += value
            const index = dateIndex.get(end.date)
            if (index !== undefined) seg.gainDaily[index] += value
          } else seg.missingGains.add('broiler_price_kg')
        }
      }
      return { dates, segments, unassigned }
    }

    const current = compute({ from, to })
    const previousResult = wantCompare ? compute({ from: prevFrom, to: prevTo }) : null

    // Peso atual dos lotes de corte ativos (última pesagem de cada lote, ponderada pelas aves vivas).
    let biomassKg = 0, weightedBirds = 0, weightedGrams = 0, withoutWeight = 0
    for (const batch of batches.values()) {
      if (batch.type !== 'broilers' || !batch.active || batch.alive <= 0 || !scoped(batch)) continue
      const grams = lastWeightG(batch)
      if (!grams) { withoutWeight += 1; continue }
      biomassKg += (grams / 1000) * batch.alive
      weightedBirds += batch.alive
      weightedGrams += grams * batch.alive
    }

    const out = (seg: Segment) => ({
      batches: seg.batches,
      costs: { total: round2(seg.costTotal), by_category: categories(seg.costByCat) },
      counts: {
        eggs_collected: seg.eggsCollected, eggs_broken: seg.eggsBroken, birds_dead: seg.birdsDead, birds_culled: seg.birdsCulled, birds_unvalued: seg.birdsUnvalued,
        weight_gain_kg: round2(seg.weightGainKg), weight_gain_batches: seg.weightGainBatches, weight_gain_missing: seg.weightGainMissing,
      },
      gains: { eggs: round2(seg.gainEggs), weight: round2(seg.gainWeight), total: round2(seg.gainEggs + seg.gainWeight) },
      losses: { birds: round2(seg.lossBirds), eggs: round2(seg.lossEggs), total: round2(seg.lossBirds + seg.lossEggs) },
      daily: { gains: series(seg.gainDaily), losses: series(seg.lossDaily), costs: series(seg.costDaily) },
      missing: { gains: [...seg.missingGains], losses: [...seg.missingLosses] },
    })
    const brief = (seg: Segment) => ({ gains: round2(seg.gainEggs + seg.gainWeight), losses: round2(seg.lossBirds + seg.lossEggs), costs: round2(seg.costTotal) })

    return NextResponse.json({
      days: length, from, to, dates: current.dates, batch: batchFilter,
      batches: batchRows.map((row) => ({ id: String(row.id), code: String(row.batch_code || row.id).slice(0, 40), type: String(row.bird_type || ''), status: String(row.status || '') })),
      prices, prices_table_missing: pricesTableMissing,
      segments: { layers: out(current.segments.layers), broilers: out(current.segments.broilers), breeders: out(current.segments.breeders) },
      unassigned: { total: round2(current.unassigned.costTotal), by_category: categories(current.unassigned.costByCat), daily: series(current.unassigned.costDaily) },
      previous: previousResult ? {
        from: prevFrom, to: prevTo,
        segments: { layers: brief(previousResult.segments.layers), broilers: brief(previousResult.segments.broilers), breeders: brief(previousResult.segments.breeders) },
        unassigned: round2(previousResult.unassigned.costTotal),
      } : null,
      broilers: { weight: { biomass_kg: round2(biomassKg), avg_g: weightedBirds > 0 ? Math.round(weightedGrams / weightedBirds) : null, batches_without_weight: withoutWeight } },
    })
  } catch (error) {
    return failure(error, 'Falha ao carregar custos e valorização')
  }
}

// Grava os preços de referência. Campo vazio = sem preço definido. O farm_id vem sempre da sessão.
export async function PUT(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')

    const values: Record<string, number | null> = {}
    for (const { key, label } of PRICE_FIELDS) {
      const raw = (body as Record<string, unknown>)[key]
      const empty = raw === '' || raw === null || raw === undefined
      const value = typeof raw === 'string' ? toNumber(raw.replace(',', '.')) : toNumber(raw)
      if (!empty && (value === null || value < 0 || value > 10_000_000)) return bad(`${label}: indique um número igual ou maior que 0.`)
      values[key] = empty ? null : value
    }

    const { data, error } = await getAdmin()
      .from('farm_prices')
      .upsert({ farm_id: farmId, ...values, updated_at: new Date().toISOString() }, { onConflict: 'farm_id' })
      .select('egg_price,broiler_price_kg,layer_bird_value')
      .single()
    if (error) {
      console.error('PUT /api/dashboard/valuation:', error)
      return bad(tableMissing(error) ? MISSING_TABLE : error.message, 500)
    }
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao guardar os preços')
  }
}