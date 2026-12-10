// Análise da produção de frangos de corte: indicadores por lote, totais da exploração, séries do período e leitura para decidir.
// Funções puras (sem base de dados): a rota carrega os registos reais e entrega-os aqui.
// Reutiliza computeIndicators (a mesma conta da página de registos do lote), por isso os números batem em todo o sistema.

import { batchPhase } from './labels'
import {
  computeIndicators, daysBetween, mergeManejoWeights,
  type CostRow as IndCost, type ManejoWaterRow, type ManejoWeightRow, type ProdRow, type Std,
} from './indicators'

/** Limites de alerta operacionais (não são padrões da linhagem): ajuste-os aqui se a vossa realidade pedir outros. */
export const BROILER_THRESHOLDS = {
  weightWarnPct: 5,        // peso abaixo do padrão da linhagem → aviso
  weightBadPct: 10,        // peso abaixo do padrão da linhagem → crítico
  noWeighingDays: 7,       // dias sem pesagem (a partir dos 7 dias de idade) → aviso
  noFeedDays: 3,           // dias sem ração registada → aviso
  weekMortalityPct: 1,     // mortalidade dos últimos 7 dias, em % das aves → aviso
  slaughterSoonDays: 7,    // abate previsto nos próximos dias → informação
} as const

export type BroilerBatchIn = {
  id: string; code: string; genetics: string | null; birds: number
  start: string; hatch: string | null; end: string | null; status: string
  unitCost: number | null; standards: Std[]
}
export type BProd = ProdRow & { batch_id: string; mortality_count?: number | null }
export type BManejo = { batch_id: string; record_date: string; average_weight_grams: number | null; water_consumption_liters: number | null }
export type BNutrition = { batch_id: string; record_date: string; consumption_kg: number | null }
export type BLoss = { batch_id: string; loss_date: string; quantity: number; loss_type: string | null }
export type BLegacy = { batch_id: string; record_date: string; mortality_count: number }
export type BCost = { batch_id: string | null; amount: number; cost_type: string | null; currency: string | null }

export type BroilersInput = {
  today: string; from: string; to: string; batchFilter: string | null
  batches: BroilerBatchIn[]; prod: BProd[]; manejo: BManejo[]; nutrition: BNutrition[]
  losses: BLoss[]; legacy: BLegacy[]; costs: BCost[]; price: number | null
}

export type Tone = 'good' | 'warn' | 'bad' | 'info'
export type Insight = { tone: Tone; title: string; text: string; batch_id?: string }
export type BatchLevel = 'ok' | 'warn' | 'bad' | 'nodata' | 'finished'
export type Projection = { kind: 'date'; date: string; days: number; gain_g_per_day: number } | { kind: 'reached' } | null

export type BroilerBatchRow = {
  id: string; code: string; status: string; genetics: string | null
  phase: string | null; age_days: number | null
  initial: number; alive: number; dead: number; culled: number
  mortality_pct: number | null; deaths_7d: number; mortality_7d_pct: number | null
  last_weight_g: number | null; last_weight_date: string | null; weight_age_days: number | null
  weight_target_g: number | null; weight_diff_pct: number | null; gain_g_day: number | null; weighings: number
  feed_total_kg: number; feed_g_bird_day: number | null
  fcr: number | null; fcr_feed_kg: number; feed_coverage_pct: number | null; epef: number | null
  water_ml_bird_day: number | null
  slaughter_target_g: number | null; projection: Projection
  days_since_weighing: number | null; days_since_feed: number | null
  biomass_kg: number | null; value: number | null; cost_total: number | null; cost_per_kg: number | null; result: number | null
  level: BatchLevel; level_label: string
}

export type BroilersAnalysis = {
  today: string; from: string; to: string; batch: string | null
  price_kg: number | null
  batches: BroilerBatchRow[]
  totals: {
    active_batches: number; finished_batches: number
    alive: number; initial: number; biomass_kg: number; avg_weight_g: number | null; avg_age_days: number | null
    mortality_pct: number | null; fcr: number | null; epef: number | null
    next_slaughter: null | { batch_id: string; code: string; date: string; days: number }
    reached_slaughter: number
    value: number | null; cost_total: number | null; result: number | null; cost_per_kg: number | null
    deaths_period: number; feed_period_kg: number
  }
  series: { dates: string[]; deaths: number[]; feed_kg: number[] }
  growth: {
    batches: { id: string; code: string; active: boolean; points: { age: number; grams: number; target: number | null }[] }[]
    standard: { age: number; value: number }[]
    slaughter_target_g: number | null
  }
  insights: Insight[]
  thresholds: typeof BROILER_THRESHOLDS
}

const r = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d
const day = (s: unknown) => String(s ?? '').slice(0, 10)
const n0 = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const group = <T extends { batch_id: string | null }>(rows: T[]) => {
  const map = new Map<string, T[]>()
  for (const row of rows) if (row.batch_id) { const list = map.get(row.batch_id); if (list) list.push(row); else map.set(row.batch_id, [row]) }
  return map
}

export function analyseBroilers(input: BroilersInput): BroilersAnalysis {
  const { today, from, to, batchFilter, price, thresholds = BROILER_THRESHOLDS } = { ...input, thresholds: BROILER_THRESHOLDS }
  const prodBy = group(input.prod), manejoBy = group(input.manejo), nutritionBy = group(input.nutrition)
  const lossBy = group(input.losses), legacyBy = group(input.legacy), costBy = group(input.costs)

  const scoped = input.batches.filter((b) => !batchFilter || b.id === batchFilter)
  const dates: string[] = []
  for (let d = from; d <= to && dates.length < 400; d = addDays(d, 1)) dates.push(d)
  const dateIndex = new Map(dates.map((d, i) => [d, i]))
  const deathsSeries = Array<number>(dates.length).fill(0)
  const feedSeries = Array<number>(dates.length).fill(0)

  const rows: BroilerBatchRow[] = []
  const growthBatches: BroilersAnalysis['growth']['batches'] = []
  let standard: { age: number; value: number }[] = []
  let slaughterTargetAny: number | null = null

  for (const b of scoped) {
    const losses = lossBy.get(b.id) ?? []
    const prod = prodBy.get(b.id) ?? []
    const active = b.status === 'active'
    const initial = Math.max(0, n0(b.birds))
    const dead = losses.reduce((s, l) => s + (l.loss_type === 'culled' ? 0 : n0(l.quantity)), 0)
    const culled = losses.reduce((s, l) => s + (l.loss_type === 'culled' ? n0(l.quantity) : 0), 0)
    const aliveAtStart = (date: string) => Math.max(0, initial - losses.reduce((s, l) => (day(l.loss_date) < date ? s + n0(l.quantity) : s), 0))

    // Ração: a Nutrição prevalece no dia em que existe (como no painel); senão, a do registo diário da produção.
    const nutrition = new Map<string, number>()
    for (const row of nutritionBy.get(b.id) ?? []) { const kg = n0(row.consumption_kg); if (kg > 0) nutrition.set(day(row.record_date), (nutrition.get(day(row.record_date)) ?? 0) + kg) }
    const isWeighing = (row: ProdRow) => row.record_kind === 'weighing' || (row.record_kind === null && row.average_weight !== null)
    const prodRows: ProdRow[] = prod.map((row) => (!isWeighing(row) && nutrition.has(day(row.record_date)) ? { ...row, feed_consumption: null } : row))
    for (const [date, kg] of nutrition) prodRows.push({ record_date: date, record_kind: 'daily', eggs_produced: null, eggs_broken: null, feed_consumption: kg, average_weight: null, sample_size: null, water_consumption: null })

    const feedByDate = new Map<string, number>()
    for (const row of prodRows) {
      if (isWeighing(row)) continue
      const kg = n0(row.feed_consumption)
      if (kg > 0) feedByDate.set(day(row.record_date), (feedByDate.get(day(row.record_date)) ?? 0) + kg)
    }
    const feedDates = [...feedByDate.keys()].sort()
    const feedTotal = feedDates.reduce((s, d) => s + (feedByDate.get(d) ?? 0), 0)
    const birdDays = feedDates.reduce((s, d) => s + aliveAtStart(d), 0)

    const manejo = manejoBy.get(b.id) ?? []
    const merged = mergeManejoWeights(prodRows, manejo as ManejoWeightRow[])
    const costsRaw = costBy.get(b.id) ?? []
    const costs: IndCost[] = costsRaw.map((c) => ({ cost_type: c.cost_type, amount: n0(c.amount), currency: c.currency }))
    const ind = computeIndicators({
      batch: { bird_type: 'broilers', birds_count: initial, start_date: b.start, hatch_date: b.hatch, end_date: b.end },
      prod: merged.rows, losses: losses.map((l) => ({ loss_date: l.loss_date, quantity: n0(l.quantity) })), costs, standards: b.standards, today,
      manejoWater: manejo as ManejoWaterRow[],
    })

    const weight = ind.weight
    const lastW = weight?.last ?? null
    const alive = ind.alive_count
    const series = weight?.series ?? []
    const first = series[0]
    const gain = lastW && first && daysBetween(first.date, lastW.date) > 0 ? r((lastW.grams - first.grams) / daysBetween(first.date, lastW.date), 1) : null
    const fcr = ind.broilers?.fcr ?? null
    const viability = initial > 0 ? (alive / initial) * 100 : null
    const weightAge = lastW?.age_days ?? null
    const epef = fcr && fcr > 0 && viability !== null && lastW && weightAge && weightAge > 0 ? Math.round((viability * (lastW.grams / 1000) * 100) / (weightAge * fcr)) : null

    // Mortalidade dos últimos 7 dias.
    const since = addDays(today, -6)
    const deaths7 = losses.reduce((s, l) => (l.loss_type !== 'culled' && day(l.loss_date) >= since ? s + n0(l.quantity) : s), 0)
    const mortality7 = alive + deaths7 > 0 ? r((deaths7 / (alive + deaths7)) * 100, 2) : null

    const lastFeed = feedDates.length ? feedDates[feedDates.length - 1] : null
    const sinceWeigh = lastW ? Math.max(0, daysBetween(lastW.date, today)) : null
    const sinceFeed = lastFeed ? Math.max(0, daysBetween(lastFeed, today)) : null

    // Valor da biomassa e resultado estimado "se vendesse hoje" (só lotes ativos, com peso e preço do kg).
    const biomass = lastW && active ? r((alive * lastW.grams) / 1000, 1) : null
    const value = biomass !== null && price ? r(biomass * price, 2) : null
    const currencies = new Set(costsRaw.map((c) => c.currency || 'MZN'))
    const costTotal = costsRaw.length && currencies.size === 1 ? r(costsRaw.reduce((s, c) => s + n0(c.amount), 0), 2) : null
    const costPerKg = costTotal !== null && costTotal > 0 && biomass !== null && biomass > 0 ? r(costTotal / biomass, 2) : null
    const result = value !== null && costTotal !== null && costTotal > 0 ? r(value - costTotal, 2) : null

    const diff = weight?.diff_pct ?? null
    let level: BatchLevel = 'ok'
    let label = 'Em ordem'
    if (!active) { level = 'finished'; label = b.status === 'ended' ? 'Culminado' : 'Terminado' }
    else if (!lastW && feedTotal === 0) { level = 'nodata'; label = 'Sem registos' }
    else if (diff !== null && diff <= -thresholds.weightBadPct) { level = 'bad'; label = 'Abaixo do padrão' }
    else if (diff !== null && diff <= -thresholds.weightWarnPct) { level = 'warn'; label = 'Abaixo do padrão' }
    else if (mortality7 !== null && mortality7 >= thresholds.weekMortalityPct) { level = 'warn'; label = 'Mortalidade alta' }
    else if ((ind.age_days ?? 0) >= 7 && (sinceWeigh === null || sinceWeigh >= thresholds.noWeighingDays)) { level = 'warn'; label = 'Sem pesagem' }
    else if (sinceFeed === null || sinceFeed >= thresholds.noFeedDays) { level = 'warn'; label = 'Sem ração registada' }

    const projection: Projection = ind.broilers?.projection
      ? ('reached' in ind.broilers.projection ? { kind: 'reached' } : { kind: 'date', date: ind.broilers.projection.date, days: ind.broilers.projection.days, gain_g_per_day: ind.broilers.projection.gain_g_per_day })
      : null

    rows.push({
      id: b.id, code: b.code, status: b.status, genetics: b.genetics,
      phase: batchPhase('broilers', ind.age_days), age_days: ind.age_days,
      initial, alive, dead, culled,
      mortality_pct: initial > 0 ? r((dead / initial) * 100, 2) : null, deaths_7d: deaths7, mortality_7d_pct: mortality7,
      last_weight_g: lastW?.grams ?? null, last_weight_date: lastW?.date ?? null, weight_age_days: weightAge,
      weight_target_g: lastW?.target ?? null, weight_diff_pct: diff, gain_g_day: gain, weighings: series.length,
      feed_total_kg: r(feedTotal, 1), feed_g_bird_day: birdDays > 0 ? Math.round((feedTotal * 1000) / birdDays) : null,
      fcr, fcr_feed_kg: ind.broilers?.feed_total_kg ?? 0, feed_coverage_pct: ind.broilers?.feed_coverage_pct ?? null, epef,
      water_ml_bird_day: ind.water?.ml_per_bird_day ?? null,
      slaughter_target_g: ind.broilers?.slaughter_target_g ?? null, projection,
      days_since_weighing: sinceWeigh, days_since_feed: sinceFeed,
      biomass_kg: biomass, value, cost_total: costTotal, cost_per_kg: costPerKg, result,
      level, level_label: label,
    })

    if (series.length) growthBatches.push({ id: b.id, code: b.code, active, points: series.filter((p) => p.age_days !== null).map((p) => ({ age: p.age_days as number, grams: p.grams, target: p.target })) })
    const curve = b.standards.filter((s) => s.metric === 'weight_g').map((s) => ({ age: s.age_days, value: s.value })).sort((x, y) => x.age - y.age)
    if (!standard.length && curve.length) standard = curve
    const slaughter = b.standards.find((s) => s.metric === 'slaughter_weight_g')
    if (slaughterTargetAny === null && slaughter) slaughterTargetAny = Number(slaughter.value)

    // Séries do período: mortes (o maior entre a produção e as baixas, para não contar duas vezes) e ração.
    const perDay = new Map<string, { prod: number; loss: number }>()
    const slot = (date: string) => { let e = perDay.get(date); if (!e) { e = { prod: 0, loss: 0 }; perDay.set(date, e) } return e }
    for (const p of prod) if (n0(p.mortality_count) > 0) slot(day(p.record_date)).prod += n0(p.mortality_count)
    for (const l of losses) if (l.loss_type !== 'culled') slot(day(l.loss_date)).loss += n0(l.quantity)
    for (const l of legacyBy.get(b.id) ?? []) slot(day(l.record_date)).loss += n0(l.mortality_count)
    for (const [date, e] of perDay) { const i = dateIndex.get(date); if (i !== undefined) deathsSeries[i] += Math.max(e.prod, e.loss) }
    for (const [date, kg] of feedByDate) { const i = dateIndex.get(date); if (i !== undefined) feedSeries[i] += kg }
  }

  // Ordem: ativos primeiro (os mais recentes em cima), depois os terminados.
  const startOf = new Map(input.batches.map((b) => [b.id, b.start]))
  rows.sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || String(startOf.get(b.id)).localeCompare(String(startOf.get(a.id))))
  growthBatches.sort((a, b) => Number(b.active) - Number(a.active))

  const live = rows.filter((row) => row.status === 'active')
  const base = batchFilter ? rows : live
  const sum = (list: BroilerBatchRow[], pick: (row: BroilerBatchRow) => number | null) => list.reduce((s, row) => s + (pick(row) ?? 0), 0)
  const weighed = base.filter((row) => row.last_weight_g !== null && row.alive > 0)
  const weightedBirds = sum(weighed, (row) => row.alive)
  const withAge = base.filter((row) => row.age_days !== null && row.alive > 0)
  const ageBirds = sum(withAge, (row) => row.alive)
  const fcrRows = base.filter((row) => row.fcr && row.fcr > 0 && row.fcr_feed_kg > 0)
  const fcrFeed = sum(fcrRows, (row) => row.fcr_feed_kg)
  const fcrBiomass = fcrRows.reduce((s, row) => s + row.fcr_feed_kg / (row.fcr as number), 0)
  const epefRows = base.filter((row) => row.epef !== null)
  const initialAll = sum(base, (row) => row.initial)
  const upcoming = live.filter((row) => row.projection?.kind === 'date')
    .map((row) => ({ batch_id: row.id, code: row.code, date: (row.projection as { date: string }).date, days: (row.projection as { days: number }).days }))
    .sort((a, b) => a.days - b.days)[0] ?? null
  const withResult = live.filter((row) => row.result !== null)
  const withValue = live.filter((row) => row.value !== null)
  const withCost = live.filter((row) => row.cost_total !== null)
  const biomassAll = sum(base, (row) => row.biomass_kg)
  const costAll = withCost.length ? r(sum(withCost, (row) => row.cost_total), 2) : null

  const totals: BroilersAnalysis['totals'] = {
    active_batches: live.length, finished_batches: rows.length - live.length,
    alive: sum(base, (row) => row.alive), initial: initialAll, biomass_kg: r(biomassAll, 1),
    avg_weight_g: weightedBirds > 0 ? Math.round(weighed.reduce((s, row) => s + (row.last_weight_g as number) * row.alive, 0) / weightedBirds) : null,
    avg_age_days: ageBirds > 0 ? Math.round(withAge.reduce((s, row) => s + (row.age_days as number) * row.alive, 0) / ageBirds) : null,
    mortality_pct: initialAll > 0 ? r((sum(base, (row) => row.dead) / initialAll) * 100, 2) : null,
    fcr: fcrFeed > 0 && fcrBiomass > 0 ? r(fcrFeed / fcrBiomass, 2) : null,
    epef: epefRows.length ? Math.round(sum(epefRows, (row) => row.epef) / epefRows.length) : null,
    next_slaughter: upcoming, reached_slaughter: live.filter((row) => row.projection?.kind === 'reached').length,
    value: withValue.length ? r(sum(withValue, (row) => row.value), 2) : null,
    cost_total: costAll,
    result: withResult.length ? r(sum(withResult, (row) => row.result), 2) : null,
    cost_per_kg: costAll !== null && costAll > 0 && biomassAll > 0 ? r(costAll / biomassAll, 2) : null,
    deaths_period: deathsSeries.reduce((s, v) => s + v, 0), feed_period_kg: r(feedSeries.reduce((s, v) => s + v, 0), 1),
  }

  // Leitura para decidir: só regras sobre dados registados.
  const insights: Insight[] = []
  for (const row of live) {
    if (row.weight_diff_pct !== null && row.weight_diff_pct <= -thresholds.weightWarnPct) {
      insights.push({ tone: row.weight_diff_pct <= -thresholds.weightBadPct ? 'bad' : 'warn', batch_id: row.id, title: `Lote ${row.code}: peso abaixo do padrão`,
        text: `Última pesagem (${dmy(row.last_weight_date as string)}): ${row.last_weight_g} g, ${Math.abs(row.weight_diff_pct).toLocaleString('pt-MZ', { maximumFractionDigits: 1 })}% abaixo dos ${row.weight_target_g} g do padrão da linhagem. Reveja ração, água, temperatura e sanidade.` })
    }
    if (row.mortality_7d_pct !== null && row.mortality_7d_pct >= thresholds.weekMortalityPct) {
      insights.push({ tone: 'warn', batch_id: row.id, title: `Lote ${row.code}: mortalidade alta esta semana`,
        text: `${row.deaths_7d} aves mortas nos últimos 7 dias (${row.mortality_7d_pct.toLocaleString('pt-MZ', { maximumFractionDigits: 2 })}% das aves).` })
    }
    if ((row.age_days ?? 0) >= 7 && (row.days_since_weighing === null || row.days_since_weighing >= thresholds.noWeighingDays)) {
      insights.push({ tone: 'warn', batch_id: row.id, title: `Lote ${row.code}: sem pesagem recente`,
        text: row.days_since_weighing === null ? 'Ainda não há nenhuma pesagem registada neste lote.' : `A última pesagem foi há ${row.days_since_weighing} dias (${dmy(row.last_weight_date as string)}).` })
    }
    if (row.days_since_feed === null || row.days_since_feed >= thresholds.noFeedDays) {
      insights.push({ tone: 'warn', batch_id: row.id, title: `Lote ${row.code}: sem ração registada`,
        text: row.days_since_feed === null ? 'Ainda não há consumo de ração registado; a conversão alimentar não pode ser calculada.' : `O último consumo de ração registado foi há ${row.days_since_feed} dias.` })
    }
    if (row.projection?.kind === 'reached') {
      insights.push({ tone: 'info', batch_id: row.id, title: `Lote ${row.code}: peso de abate atingido`, text: `O peso médio já chegou aos ${row.slaughter_target_g} g definidos para o abate. Planeie a venda.` })
    } else if (row.projection?.kind === 'date' && row.projection.days <= thresholds.slaughterSoonDays) {
      insights.push({ tone: 'info', batch_id: row.id, title: `Lote ${row.code}: abate próximo`, text: `Peso de abate previsto para ${dmy(row.projection.date)} (daqui a ${row.projection.days} dias, a +${row.projection.gain_g_per_day} g/dia).` })
    }
  }
  const noStd = live.filter((row) => row.last_weight_g !== null && row.weight_target_g === null).map((row) => row.code)
  if (noStd.length) insights.push({ tone: 'info', title: 'Sem padrão da linhagem para comparar', text: `Lote(s) ${noStd.join(', ')}: associe uma linhagem do catálogo e preencha os padrões em Configuração → Padrões das linhagens para comparar o peso com o alvo.` })
  if (!price && live.some((row) => row.last_weight_g !== null)) insights.push({ tone: 'info', title: 'Defina o preço do kg de frango', text: 'Com o preço do kg, o sistema estima o valor da biomassa viva e o resultado dos lotes ativos.' })
  const order: Record<Tone, number> = { bad: 0, warn: 1, info: 2, good: 3 }
  insights.sort((a, b) => order[a.tone] - order[b.tone])
  if (!insights.length && live.length && live.some((row) => row.level === 'ok')) insights.push({ tone: 'good', title: 'Tudo em ordem', text: 'Nenhum lote ativo tem alertas com os registos atuais.' })

  return {
    today, from, to, batch: batchFilter, price_kg: price, batches: rows, totals,
    series: { dates, deaths: deathsSeries, feed_kg: feedSeries.map((v) => r(v, 1)) },
    growth: { batches: growthBatches.slice(0, 6), standard, slaughter_target_g: slaughterTargetAny },
    insights, thresholds,
  }
}