export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { failure, getAdmin, toNumber } from '@/lib/batches/server'
import { analyseLayers, type CostRow, type LayerBatch, type LegacyRow, type LossRow, type ProdRow } from '@/lib/batches/layers-economics'
import type { StdPoint } from '@/lib/batches/layers-forecast'

type Row = Record<string, unknown>

const MIGRATION = 'Falta executar o ficheiro 17_postura_favos.sql no Supabase (SQL Editor) e tente de novo.'
const MISSING_TABLE = 'Falta criar a tabela de preços. Execute o ficheiro 05_farm_prices.sql no Supabase (SQL Editor) e tente de novo.'
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 366
const HORIZONS = [7, 14, 30]

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : 0 }
const dayOf = (value: unknown) => String(value || '').slice(0, 10)
const norm = (value: unknown) => String(value ?? '').trim().toLowerCase()
const todayMaputo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const span = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1

/** Período pedido (máx. 366 dias, nunca depois de hoje). Sem datas válidas, os últimos 30 dias. */
function resolveRange(params: URLSearchParams, today: string) {
  const f = params.get('from'), t = params.get('to')
  if (f && t && ISO_DATE.test(f) && ISO_DATE.test(t) && !Number.isNaN(Date.parse(f)) && !Number.isNaN(Date.parse(t))) {
    const to = t > today ? today : t
    let from = f > to ? to : f
    if (span(from, to) > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1))
    return { from, to }
  }
  return { from: addDays(today, -29), to: today }
}

type Page = PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string } | null }>

/** O Supabase devolve no máximo 1000 linhas por pedido: lê por páginas. */
async function fetchAll(name: string, build: (from: number, to: number) => Page): Promise<Row[]> {
  const rows: Row[] = []
  for (let page = 0; page < 30; page++) {
    const { data, error } = await build(page * 1000, page * 1000 + 999)
    if (error) { console.error(`GET /api/dashboard/layers-analysis: ${name} falhou:`, error.message); break }
    const chunk = (data ?? []) as Row[]
    rows.push(...chunk)
    if (chunk.length < 1000) break
  }
  return rows
}

const isMissingColumn = (error: { code?: string; message: string }) => error.code === '42703' || /eggs_per_tray|tray_cost/.test(error.message)
const isMissingTable = (error: { code?: string; message: string }) => error.code === '42P01' || error.code === 'PGRST205' || /farm_prices/.test(error.message)

// Análise de postura: valorização, custo por ovo/favo, ponto de equilíbrio, previsão de ovos e leitura para decidir.
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()
    const params = request.nextUrl.searchParams
    const today = todayMaputo()
    const { from, to } = resolveRange(params, today)
    const horizonRaw = Number(params.get('horizon'))
    const horizon = HORIZONS.includes(horizonRaw) ? horizonRaw : 14
    const batchParam = params.get('batch')
    const batchFilter = batchParam && /^[0-9a-f-]{36}$/i.test(batchParam) ? batchParam : null
    const activeOnly = params.get('active_only') === 'true'
    const includeShared = params.get('shared') === '1'
    // A previsão precisa dos últimos dias mesmo que o período escolhido seja antigo ou curto.
    const prodFrom = (addDays(today, -35) < from ? addDays(today, -35) : from)

    const batchRows = (await fetchAll('lotes', (a, b) => admin.from('batches').select('*').eq('farm_id', farmId).in('bird_type', ['layers', 'breeders']).range(a, b)))
      .filter((row) => !activeOnly || row.status === 'active')
    const ids = batchRows.map((row) => String(row.id))

    // Curvas de postura das linhagens (preenchidas em Configuração → Padrões das linhagens).
    const [geneticsRes, standardsRes] = await Promise.all([
      admin.from('genetics').select('id, genetic_name').eq('farm_id', farmId),
      admin.from('genetics_standards').select('genetics_id, age_days, value').eq('farm_id', farmId).eq('metric', 'laying_rate'),
    ])
    const curveById = new Map<string, StdPoint[]>()
    for (const row of (standardsRes.error ? [] : standardsRes.data || []) as Row[]) {
      const key = String(row.genetics_id)
      const list = curveById.get(key) ?? []
      list.push({ age_days: num(row.age_days), value: num(row.value) })
      curveById.set(key, list)
    }
    const geneticsByName = new Map<string, string>()
    for (const row of (geneticsRes.error ? [] : geneticsRes.data || []) as Row[]) geneticsByName.set(norm(row.genetic_name), String(row.id))

    const batches: LayerBatch[] = batchRows.map((row) => {
      const genetics = row.genetics ? String(row.genetics) : null
      const unit = num(row.unit_cost)
      return {
        id: String(row.id), code: String(row.batch_code || row.id).slice(0, 40), genetics, birds: num(row.birds_count),
        start: dayOf(row.start_date), hatch: row.hatch_date ? dayOf(row.hatch_date) : null, end: row.end_date ? dayOf(row.end_date) : null,
        status: String(row.status || ''), unitCost: unit > 0 ? unit : null,
        standards: curveById.get(geneticsByName.get(norm(genetics)) ?? '') ?? [],
      }
    })

    const [productionRaw, lossRaw, legacyRaw, costRaw, pricesRes] = await Promise.all([
      ids.length ? fetchAll('produção', (a, b) => admin.from('production_records').select('*').eq('farm_id', farmId).in('batch_id', ids).gte('record_date', prodFrom).lte('record_date', today).range(a, b)) : Promise.resolve([] as Row[]),
      ids.length ? fetchAll('baixas', (a, b) => admin.from('batch_losses').select('batch_id,loss_date,quantity,loss_type').eq('farm_id', farmId).in('batch_id', ids).range(a, b)) : Promise.resolve([] as Row[]),
      ids.length ? fetchAll('gestão diária', (a, b) => admin.from('daily_management_records').select('batch_id,record_date,mortality_count').eq('farm_id', farmId).in('batch_id', ids).is('batch_loss_id', null).gt('mortality_count', 0).gte('record_date', from).lte('record_date', to).range(a, b)) : Promise.resolve([] as Row[]),
      fetchAll('custos', (a, b) => admin.from('cost_records').select('*').eq('farm_id', farmId).gte('record_date', from).lte('record_date', to).range(a, b)),
      admin.from('farm_prices').select('egg_price,layer_bird_value,eggs_per_tray,tray_cost').eq('farm_id', farmId).maybeSingle(),
    ])

    // Preços: se as colunas novas ainda não existem, usa só as antigas e avisa.
    let migrationMissing = false, pricesTableMissing = false
    let stored: Row = {}
    if (pricesRes.error) {
      if (isMissingColumn(pricesRes.error)) {
        migrationMissing = true
        const old = await admin.from('farm_prices').select('egg_price,layer_bird_value').eq('farm_id', farmId).maybeSingle()
        if (old.error) { pricesTableMissing = isMissingTable(old.error); console.error('GET /api/dashboard/layers-analysis: preços:', old.error.message) } else stored = (old.data ?? {}) as Row
      } else { pricesTableMissing = isMissingTable(pricesRes.error); console.error('GET /api/dashboard/layers-analysis: preços:', pricesRes.error.message) }
    } else stored = (pricesRes.data ?? {}) as Row
    const positive = (value: unknown) => { const v = toNumber(value); return v !== null && v > 0 ? v : null }
    const perTray = Math.round(num(stored.eggs_per_tray))
    const prices = { egg_price: positive(stored.egg_price), layer_bird_value: positive(stored.layer_bird_value), eggs_per_tray: perTray >= 1 && perTray <= 100 ? perTray : 30, tray_cost: positive(stored.tray_cost) }

    // Só contam registos de postura (as pesagens ficam de fora).
    const prod: ProdRow[] = productionRaw
      .filter((row) => row.record_kind !== 'weighing' && (row.average_weight === null || row.average_weight === undefined))
      .map((row) => ({ batch_id: String(row.batch_id), date: dayOf(row.record_date), eggs: num(row.eggs_produced), broken: num(row.eggs_broken), feed_kg: row.feed_consumption === null || row.feed_consumption === undefined ? null : num(row.feed_consumption), dead: num(row.mortality_count), water_l: row.water_consumption === null || row.water_consumption === undefined ? null : num(row.water_consumption) }))
    const losses: LossRow[] = lossRaw.map((row) => ({ batch_id: String(row.batch_id), date: dayOf(row.loss_date), qty: num(row.quantity), culled: row.loss_type === 'culled' }))
    const legacy: LegacyRow[] = legacyRaw.map((row) => ({ batch_id: String(row.batch_id), date: dayOf(row.record_date), dead: num(row.mortality_count) }))
    const idSet = new Set(ids)
    const costs: CostRow[] = costRaw
      .filter((row) => !row.batch_id || idSet.has(String(row.batch_id)))
      .map((row) => ({ batch_id: row.batch_id ? String(row.batch_id) : null, date: dayOf(row.record_date), amount: num(row.amount), type: row.cost_type ? String(row.cost_type) : null, text: `${row.description ?? ''} ${row.notes ?? ''}` }))

    const analysis = analyseLayers({ today, from, to, horizon, batchFilter, includeShared, batches, prod, losses, legacy, costs, prices })
    return NextResponse.json({ ...analysis, batch: batchFilter, batch_options: batches.map((b) => ({ id: b.id, code: b.code, status: b.status })), migration_missing: migrationMissing, prices_table_missing: pricesTableMissing })
  } catch (error) {
    return failure(error, 'Falha ao carregar a análise de postura')
  }
}

// Grava o preço do ovo e os dados do favo. Campo vazio = sem valor. O farm_id vem sempre da sessão.
export async function PUT(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const input = body as Record<string, unknown>

    const money = (raw: unknown, label: string): { value: number | null; error?: string } => {
      if (raw === '' || raw === null || raw === undefined) return { value: null }
      const value = typeof raw === 'string' ? toNumber(raw.replace(',', '.')) : toNumber(raw)
      if (value === null || value < 0 || value > 10_000_000) return { value: null, error: `${label}: indique um número igual ou maior que 0.` }
      return { value }
    }
    const egg = money(input.egg_price, 'Preço do ovo')
    const tray = money(input.tray_cost, 'Custo do favo')
    if (egg.error || tray.error) return bad((egg.error || tray.error) as string)
    const perRaw = typeof input.eggs_per_tray === 'string' ? toNumber(input.eggs_per_tray.replace(',', '.')) : toNumber(input.eggs_per_tray)
    if (perRaw === null || !Number.isInteger(perRaw) || perRaw < 1 || perRaw > 100) return bad('Ovos por favo: indique um número inteiro entre 1 e 100 (por exemplo 30).')

    const { data, error } = await getAdmin()
      .from('farm_prices')
      .upsert({ farm_id: farmId, egg_price: egg.value, tray_cost: tray.value, eggs_per_tray: perRaw, updated_at: new Date().toISOString() }, { onConflict: 'farm_id' })
      .select('egg_price,tray_cost,eggs_per_tray')
      .single()
    if (error) {
      console.error('PUT /api/dashboard/layers-analysis:', error)
      return bad(isMissingColumn(error) ? MIGRATION : isMissingTable(error) ? MISSING_TABLE : error.message, 500)
    }
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao guardar os preços')
  }
}