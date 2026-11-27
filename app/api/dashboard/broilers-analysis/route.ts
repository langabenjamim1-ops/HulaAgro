export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { failure, getAdmin, toNumber } from '@/lib/batches/server'
import {
  analyseBroilers, type BCost, type BLegacy, type BLoss, type BManejo, type BNutrition, type BProd, type BroilerBatchIn,
} from '@/lib/batches/broilers-analysis'
import type { Std } from '@/lib/batches/indicators'

type Row = Record<string, unknown>

const MISSING_TABLE = 'Falta criar a tabela de preços. Execute o ficheiro 05_farm_prices.sql no Supabase (SQL Editor) e tente de novo.'
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 366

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

/** O Supabase devolve no máximo 1000 linhas por pedido: lê por páginas. Se a leitura falhar, devolve o que já leu (e regista o erro). */
async function fetchAll(name: string, build: (from: number, to: number) => Page): Promise<Row[]> {
  const rows: Row[] = []
  for (let page = 0; page < 30; page++) {
    const { data, error } = await build(page * 1000, page * 1000 + 999)
    if (error) { console.error(`GET /api/dashboard/broilers-analysis: ${name} falhou:`, error.message); break }
    const chunk = (data ?? []) as Row[]
    rows.push(...chunk)
    if (chunk.length < 1000) break
  }
  return rows
}

const isMissingTable = (error: { code?: string; message: string }) => error.code === '42P01' || error.code === 'PGRST205' || /farm_prices/.test(error.message)

// Análise dos frangos de corte: peso contra o padrão, conversão alimentar, mortalidade, previsão de abate, valor da biomassa e alertas.
// A mesma rota serve a página Produção → Frangos de corte e a secção do painel principal.
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()
    const params = request.nextUrl.searchParams
    const today = todayMaputo()
    const { from, to } = resolveRange(params, today)
    const batchParam = params.get('batch')
    const batchFilter = batchParam && /^[0-9a-f-]{36}$/i.test(batchParam) ? batchParam : null
    const includeFinished = params.get('finished') === '1'

    const allBatches = await fetchAll('lotes', (a, b) => admin.from('batches').select('*').eq('farm_id', farmId).eq('bird_type', 'broilers').order('start_date', { ascending: false }).range(a, b))
    // Lotes terminados só entram se o período os apanha (ou se foram escolhidos / pedidos).
    const inScope = allBatches.filter((row) => {
      if (batchFilter) return String(row.id) === batchFilter
      if (row.status === 'active') return true
      return includeFinished || !row.end_date || dayOf(row.end_date) >= from
    })
    const ids = inScope.map((row) => String(row.id))

    // Padrões das linhagens (peso e peso de abate), preenchidos em Configuração → Padrões das linhagens.
    const [geneticsRes, standardsRes] = await Promise.all([
      admin.from('genetics').select('id, genetic_name').eq('farm_id', farmId),
      admin.from('genetics_standards').select('genetics_id, metric, age_days, value').eq('farm_id', farmId).in('metric', ['weight_g', 'slaughter_weight_g']),
    ])
    const stdById = new Map<string, Std[]>()
    for (const row of (standardsRes.error ? [] : standardsRes.data || []) as Row[]) {
      const key = String(row.genetics_id)
      const list = stdById.get(key) ?? []
      list.push({ metric: row.metric as Std['metric'], age_days: num(row.age_days), value: num(row.value) })
      stdById.set(key, list)
    }
    const geneticsByName = new Map<string, string>()
    for (const row of (geneticsRes.error ? [] : geneticsRes.data || []) as Row[]) geneticsByName.set(norm(row.genetic_name), String(row.id))

    const batches: BroilerBatchIn[] = inScope.map((row) => {
      const genetics = row.genetics ? String(row.genetics) : null
      const unit = num(row.unit_cost)
      return {
        id: String(row.id), code: String(row.batch_code || row.id).slice(0, 40), genetics, birds: num(row.birds_count),
        start: dayOf(row.start_date), hatch: row.hatch_date ? dayOf(row.hatch_date) : null, end: row.end_date ? dayOf(row.end_date) : null,
        status: String(row.status || ''), unitCost: unit > 0 ? unit : null,
        standards: stdById.get(geneticsByName.get(norm(genetics)) ?? '') ?? [],
      }
    })

    const none = Promise.resolve([] as Row[])
    const [prodRaw, manejoRaw, legacyRaw, nutritionRaw, lossRaw, costRaw, pricesRes] = await Promise.all([
      ids.length ? fetchAll('produção', (a, b) => admin.from('production_records').select('batch_id,record_date,record_kind,feed_consumption,water_consumption,average_weight,sample_size,mortality_count').eq('farm_id', farmId).in('batch_id', ids).order('record_date', { ascending: true }).order('id').range(a, b)) : none,
      ids.length ? fetchAll('manejo diário', (a, b) => admin.from('daily_management_records').select('batch_id,record_date,average_weight_grams,water_consumption_liters').eq('farm_id', farmId).in('batch_id', ids).or('average_weight_grams.not.is.null,water_consumption_liters.not.is.null').order('record_date', { ascending: true }).order('id').range(a, b)) : none,
      ids.length ? fetchAll('mortalidade antiga', (a, b) => admin.from('daily_management_records').select('batch_id,record_date,mortality_count').eq('farm_id', farmId).in('batch_id', ids).is('batch_loss_id', null).gt('mortality_count', 0).order('id').range(a, b)) : none,
      ids.length ? fetchAll('nutrição', (a, b) => admin.from('nutrition_records').select('batch_id,record_date,consumption_kg').eq('farm_id', farmId).in('batch_id', ids).order('record_date', { ascending: true }).order('id').range(a, b)) : none,
      ids.length ? fetchAll('baixas', (a, b) => admin.from('batch_losses').select('batch_id,loss_date,quantity,loss_type').eq('farm_id', farmId).in('batch_id', ids).order('id').range(a, b)) : none,
      ids.length ? fetchAll('custos', (a, b) => admin.from('cost_records').select('batch_id,amount,cost_type,currency').eq('farm_id', farmId).in('batch_id', ids).order('id').range(a, b)) : none,
      admin.from('farm_prices').select('broiler_price_kg').eq('farm_id', farmId).maybeSingle(),
    ])

    let pricesTableMissing = false
    if (pricesRes.error) { console.error('GET /api/dashboard/broilers-analysis: preços:', pricesRes.error.message); pricesTableMissing = isMissingTable(pricesRes.error) }
    const stored = Number((pricesRes.data as Row | null)?.broiler_price_kg)
    const price = Number.isFinite(stored) && stored > 0 ? stored : null

    const prod: BProd[] = prodRaw.map((row) => ({
      batch_id: String(row.batch_id), record_date: dayOf(row.record_date), record_kind: (row.record_kind as string | null) ?? null,
      eggs_produced: null, eggs_broken: null,
      feed_consumption: row.feed_consumption === null || row.feed_consumption === undefined ? null : num(row.feed_consumption),
      water_consumption: row.water_consumption === null || row.water_consumption === undefined ? null : num(row.water_consumption),
      average_weight: row.average_weight === null || row.average_weight === undefined ? null : num(row.average_weight),
      sample_size: row.sample_size === null || row.sample_size === undefined ? null : num(row.sample_size),
      mortality_count: row.mortality_count === null || row.mortality_count === undefined ? null : num(row.mortality_count),
    }))
    const manejo: BManejo[] = manejoRaw.map((row) => ({
      batch_id: String(row.batch_id), record_date: dayOf(row.record_date),
      average_weight_grams: row.average_weight_grams === null || row.average_weight_grams === undefined ? null : num(row.average_weight_grams),
      water_consumption_liters: row.water_consumption_liters === null || row.water_consumption_liters === undefined ? null : num(row.water_consumption_liters),
    }))
    const nutrition: BNutrition[] = nutritionRaw.map((row) => ({ batch_id: String(row.batch_id), record_date: dayOf(row.record_date), consumption_kg: row.consumption_kg === null ? null : num(row.consumption_kg) }))
    const losses: BLoss[] = lossRaw.map((row) => ({ batch_id: String(row.batch_id), loss_date: dayOf(row.loss_date), quantity: num(row.quantity), loss_type: row.loss_type ? String(row.loss_type) : null }))
    const legacy: BLegacy[] = legacyRaw.map((row) => ({ batch_id: String(row.batch_id), record_date: dayOf(row.record_date), mortality_count: num(row.mortality_count) }))
    const costs: BCost[] = costRaw.map((row) => ({ batch_id: row.batch_id ? String(row.batch_id) : null, amount: num(row.amount), cost_type: row.cost_type ? String(row.cost_type) : null, currency: row.currency ? String(row.currency) : null }))

    const analysis = analyseBroilers({ today, from, to, batchFilter, batches, prod, manejo, nutrition, losses, legacy, costs, price })
    return NextResponse.json({
      ...analysis,
      batch_options: allBatches.map((row) => ({ id: String(row.id), code: String(row.batch_code || row.id).slice(0, 40), status: String(row.status || '') })),
      prices_table_missing: pricesTableMissing,
    })
  } catch (error) {
    return failure(error, 'Falha ao carregar a análise de frangos de corte')
  }
}

// Grava o preço do kg de frango de corte (só esta coluna: não mexe nos outros preços). O farm_id vem sempre da sessão.
export async function PUT(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const raw = (body as Record<string, unknown>).broiler_price_kg
    const empty = raw === '' || raw === null || raw === undefined
    const value = typeof raw === 'string' ? toNumber(raw.replace(',', '.')) : toNumber(raw)
    if (!empty && (value === null || value < 0 || value > 10_000_000)) return bad('Preço do kg: indique um número igual ou maior que 0.')

    const { data, error } = await getAdmin()
      .from('farm_prices')
      .upsert({ farm_id: farmId, broiler_price_kg: empty ? null : value, updated_at: new Date().toISOString() }, { onConflict: 'farm_id' })
      .select('broiler_price_kg')
      .single()
    if (error) {
      console.error('PUT /api/dashboard/broilers-analysis:', error)
      return bad(isMissingTable(error) ? MISSING_TABLE : error.message, 500)
    }
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao guardar o preço do kg')
  }
}