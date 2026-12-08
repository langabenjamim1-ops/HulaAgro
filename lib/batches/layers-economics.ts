// Economia da postura: valorização, custo por ovo/favo, ponto de equilíbrio, previsão e leitura para decidir.
// Funções puras: a rota carrega os dados e entrega-os aqui. Tudo parte de registos reais e dos preços definidos pelo utilizador.

import { addDays, daysBetween, daysToBreakEven, forecastBatch, interpolateStd, totalBand, type BreakEvenWhen, type Forecast, type HistoryDay, type StdPoint } from './layers-forecast'

export type LayerBatch = {
  id: string; code: string; genetics: string | null; birds: number; start: string; hatch: string | null; end: string | null
  status: string; unitCost: number | null; standards: StdPoint[]
}
export type ProdRow = { batch_id: string; date: string; eggs: number; broken: number; feed_kg: number | null; dead: number; water_l?: number | null }
export type LossRow = { batch_id: string; date: string; qty: number; culled: boolean }
export type LegacyRow = { batch_id: string; date: string; dead: number }
export type CostRow = { batch_id: string | null; date: string; amount: number; type: string | null; text: string }
export type PricesIn = { egg_price: number | null; layer_bird_value: number | null; eggs_per_tray: number; tray_cost: number | null }

export type Tone = 'good' | 'warn' | 'bad' | 'info'
export type Insight = { tone: Tone; title: string; text: string }
export type TrayMode = 'registado' | 'estimado' | 'sem_custo'
type Amount = { name: string; value: number }

export const TRAY_LABEL = 'Favos (embalagem)'
const CATEGORY_LABELS: Record<string, string> = { feed: 'Ração', health: 'Saúde', operational: 'Operacional', personnel: 'Pessoal', utilities: 'Serviços', other: 'Outros' }
const FEED = 'Ração'

const r2 = (v: number) => Math.round(v * 100) / 100
const r1 = (v: number) => Math.round(v * 10) / 10
const r3 = (v: number) => Math.round(v * 1000) / 1000
const fin = (v: number) => (Number.isFinite(v) ? v : 0)
const money = (v: number) => `MZN ${v.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dec = (v: number) => v.toLocaleString('pt-MZ', { maximumFractionDigits: 1 })
const int = (v: number) => Math.round(v).toLocaleString('pt-MZ')
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export const isTrayCost = (c: Pick<CostRow, 'type' | 'text'>) => ['packaging', 'embalagem'].includes(String(c.type ?? '').toLowerCase()) || /favo|embalag|bandeja|tray/i.test(c.text)
const categoryOf = (c: CostRow) => {
  if (isTrayCost(c)) return TRAY_LABEL
  const raw = String(c.type || 'other')
  return CATEGORY_LABELS[raw] || (raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Outros')
}
const addTo = (map: Map<string, number>, key: string, value: number) => map.set(key, (map.get(key) || 0) + value)
const listOf = (map: Map<string, number>): Amount[] => [...map.entries()].map(([name, value]) => ({ name, value: r2(value) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)

export type Input = {
  today: string; from: string; to: string; horizon: number; batchFilter: string | null; includeShared: boolean
  batches: LayerBatch[]; prod: ProdRow[]; losses: LossRow[]; legacy: LegacyRow[]; costs: CostRow[]; prices: PricesIn
}

type Core = { eggs: number; broken: number; good: number; recordBirdDays: number; calBirdDays: number; costsNoTray: number; tray: number; price: number | null }
/** Custos e pontos de equilíbrio de um grupo (um lote ou a exploração). */
function econ(x: Core) {
  const rate = x.recordBirdDays > 0 ? (x.eggs / x.recordBirdDays) * 100 : null
  const total = x.costsNoTray + x.tray
  const costPerGood = x.good > 0 ? total / x.good : null
  const trayPerGood = x.good > 0 ? x.tray / x.good : 0
  const brokenShare = x.eggs > 0 ? x.broken / x.eggs : 0
  const costPerBirdDay = x.calBirdDays > 0 ? x.costsNoTray / x.calBirdDays : null
  let breakEvenRate: number | null = null
  if (x.price !== null && costPerBirdDay !== null) {
    const net = (x.price - trayPerGood) * (1 - brokenShare)
    breakEvenRate = net > 0 ? (costPerBirdDay / net) * 100 : null
  }
  return { rate, total, costPerGood, trayPerGood, brokenShare, costPerBirdDay, breakEvenRate }
}

export function analyseLayers(input: Input) {
  const { today, from, to, horizon, batchFilter, prices } = input
  const includeShared = input.includeShared && !batchFilter
  const eps = prices.eggs_per_tray > 0 ? prices.eggs_per_tray : 30
  const price = prices.egg_price !== null && prices.egg_price > 0 ? prices.egg_price : null
  const trayCostSet = prices.tray_cost !== null && prices.tray_cost > 0 ? prices.tray_cost : null
  const batches = input.batches.filter((b) => !batchFilter || b.id === batchFilter)
  const ids = new Set(batches.map((b) => b.id))
  const inRange = (d: string) => d >= from && d <= to

  // Favos: se já há custos de favos/embalagem registados no período, usam-se esses; senão estima-se pelo custo do favo.
  const periodCosts = input.costs.filter((c) => inRange(c.date) && c.amount > 0 && (c.batch_id === null || ids.has(c.batch_id)))
  const trayRecorded = periodCosts.filter(isTrayCost).reduce((s, c) => s + c.amount, 0)
  const trayMode: TrayMode = trayRecorded > 0 ? 'registado' : trayCostSet ? 'estimado' : 'sem_custo'

  type Row = {
    batch: LayerBatch; alive: number; ageDays: number | null; core: Core; costByCat: Map<string, number>; feedKg: number; feedBirdDays: number
    dead: number; culled: number; lossBirds: number; unvalued: number; history: HistoryDay[]; lastEggDay: string | null; mortPerDay: number
    deadTotal: number; curve: { week: number; rate: number | null; std: number | null }[]
  }
  const rows: Row[] = []
  // Série diária da exploração (para os gráficos da página de produção): ovos, partidos, aves com registo, ração, água e mortes.
  type DayAgg = { eggs: number; broken: number; alive: number; feed: number; water: number; dead: number }
  const dayAgg = new Map<string, DayAgg>()
  const bump = (date: string) => { let d = dayAgg.get(date); if (!d) { d = { eggs: 0, broken: 0, alive: 0, feed: 0, water: 0, dead: 0 }; dayAgg.set(date, d) } return d }

  for (const batch of batches) {
    const lossB = input.losses.filter((l) => l.batch_id === batch.id)
    const aliveAtStart = (d: string) => Math.max(0, batch.birds - lossB.reduce((s, l) => (l.date < d ? s + l.qty : s), 0))
    const alive = Math.max(0, batch.birds - lossB.reduce((s, l) => (l.date <= today ? s + l.qty : s), 0))

    const perDay = new Map<string, { eggs: number; broken: number; feed: number; hasFeed: boolean; dead: number; water: number }>()
    for (const p of input.prod) {
      if (p.batch_id !== batch.id) continue
      const g = perDay.get(p.date) ?? { eggs: 0, broken: 0, feed: 0, hasFeed: false, dead: 0, water: 0 }
      g.eggs += p.eggs; g.broken += p.broken; g.dead += p.dead
      if (p.water_l !== null && p.water_l !== undefined && p.water_l > 0) g.water += p.water_l
      if (p.feed_kg !== null && p.feed_kg > 0) { g.feed += p.feed_kg; g.hasFeed = true }
      perDay.set(p.date, g)
    }

    const core: Core = { eggs: 0, broken: 0, good: 0, recordBirdDays: 0, calBirdDays: 0, costsNoTray: 0, tray: 0, price }
    let feedKg = 0, feedBirdDays = 0, dead = 0, culled = 0
    for (const [date, g] of perDay) {
      if (!inRange(date)) continue
      const a = aliveAtStart(date)
      core.eggs += g.eggs; core.broken += g.broken; core.good += Math.max(0, g.eggs - g.broken)
      core.recordBirdDays += a
      if (g.hasFeed) { feedKg += g.feed; feedBirdDays += a }
      const day = bump(date)
      day.eggs += g.eggs; day.broken += g.broken; day.alive += a; day.feed += g.feed; day.water += g.water
    }
    // Aves-dia do calendário (para o custo por ave por dia): do início do período (ou do lote) até ao fim (ou fim do lote).
    const calStart = batch.start > from ? batch.start : from
    const calEnd = batch.end && batch.end < to ? batch.end : to
    for (let d = calStart, guard = 0; d <= calEnd && guard < 400; d = addDays(d, 1), guard++) core.calBirdDays += aliveAtStart(d)

    // Mortes: por dia, o maior entre a produção e (baixas + gestão diária antiga), para não contar a mesma ave duas vezes.
    const deadDays = new Set<string>()
    for (const [date, g] of perDay) if (inRange(date) && g.dead > 0) deadDays.add(date)
    for (const l of lossB) if (inRange(l.date)) deadDays.add(l.date)
    for (const l of input.legacy) if (l.batch_id === batch.id && inRange(l.date)) deadDays.add(l.date)
    for (const date of deadDays) {
      const prodDead = perDay.get(date)?.dead ?? 0
      const lossDead = lossB.filter((l) => l.date === date && !l.culled).reduce((s, l) => s + l.qty, 0)
        + input.legacy.filter((l) => l.batch_id === batch.id && l.date === date).reduce((s, l) => s + l.dead, 0)
      dead += Math.max(prodDead, lossDead)
      bump(date).dead += Math.max(prodDead, lossDead)
      culled += lossB.filter((l) => l.date === date && l.culled).reduce((s, l) => s + l.qty, 0)
    }
    const unit = batch.unitCost ?? prices.layer_bird_value
    const lossBirds = unit ? (dead + culled) * unit : 0
    const unvalued = unit ? 0 : dead + culled

    const costByCat = new Map<string, number>()
    for (const c of periodCosts) {
      if (c.batch_id !== batch.id) continue
      if (isTrayCost(c)) { if (trayMode === 'registado') core.tray += c.amount; addTo(costByCat, TRAY_LABEL, c.amount) } else { core.costsNoTray += c.amount; addTo(costByCat, categoryOf(c), c.amount) }
    }
    if (trayMode === 'estimado') { core.tray = (core.good / eps) * (trayCostSet as number); if (core.tray > 0) addTo(costByCat, TRAY_LABEL, core.tray) }

    // Histórico recente (só para a previsão) e mortalidade média dos últimos 30 dias.
    const history: HistoryDay[] = [...perDay.entries()].filter(([d]) => d <= today).sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, g]) => ({ date, eggs: g.eggs, alive: aliveAtStart(date) }))
    const since = addDays(today, -30)
    const mortPerDay = lossB.filter((l) => l.date > since && l.date <= today).reduce((s, l) => s + l.qty, 0) / 30

    // Curva de postura real por semana de idade (só com data de nascimento), com o padrão da linhagem ao lado.
    const deadTotal = lossB.filter((l) => !l.culled && l.date <= today).reduce((s, l) => s + l.qty, 0)
    const weeks = new Map<number, { eggs: number; alive: number }>()
    if (batch.hatch) {
      for (const [date, g] of perDay) {
        if (date > today) continue
        const age = daysBetween(batch.hatch, date)
        if (age < 0) continue
        const w = Math.floor(age / 7)
        const c = weeks.get(w) ?? { eggs: 0, alive: 0 }
        c.eggs += g.eggs; c.alive += aliveAtStart(date)
        weeks.set(w, c)
      }
    }
    const curve: Row['curve'] = [...weeks.entries()].filter(([, c]) => c.alive > 0).sort(([a], [b]) => a - b)
      .map(([week, c]) => ({ week, rate: r1((c.eggs / c.alive) * 100), std: (() => { const v = interpolateStd(batch.standards, week * 7 + 3); return v === null ? null : r1(v) })() }))
    if (curve.length) {
      const last = curve[curve.length - 1].week
      for (let w = last + 1; w <= last + 4; w++) { const v = interpolateStd(batch.standards, w * 7 + 3); if (v !== null) curve.push({ week: w, rate: null, std: r1(v) }) }
    }

    const ref = batch.hatch ?? null
    rows.push({ batch, alive, ageDays: ref ? Math.max(0, daysBetween(ref, today)) : null, core, costByCat, feedKg, feedBirdDays, dead, culled, lossBirds, unvalued, history, lastEggDay: history.length ? history[history.length - 1].date : null, mortPerDay, deadTotal, curve })
  }

  // ───── Exploração (soma dos lotes + custos sem lote, se pedido) ─────
  const shared = new Map<string, number>()
  let sharedNoTray = 0
  for (const c of periodCosts) {
    if (c.batch_id !== null) continue
    addTo(shared, categoryOf(c), c.amount)
    if (!isTrayCost(c)) sharedNoTray += c.amount
  }
  const sharedTrayRecorded = periodCosts.filter((c) => c.batch_id === null && isTrayCost(c)).reduce((s, c) => s + c.amount, 0)
  const sharedTotal = [...shared.values()].reduce((s, v) => s + v, 0)

  const farm: Core = { eggs: 0, broken: 0, good: 0, recordBirdDays: 0, calBirdDays: 0, costsNoTray: 0, tray: 0, price }
  const catMap = new Map<string, number>()
  let feedKg = 0, feedBirdDays = 0, dead = 0, culled = 0, lossBirds = 0, unvalued = 0, aliveTotal = 0
  for (const x of rows) {
    farm.eggs += x.core.eggs; farm.broken += x.core.broken; farm.good += x.core.good; farm.recordBirdDays += x.core.recordBirdDays; farm.calBirdDays += x.core.calBirdDays
    farm.costsNoTray += x.core.costsNoTray; farm.tray += x.core.tray
    for (const [k, v] of x.costByCat) addTo(catMap, k, v)
    feedKg += x.feedKg; feedBirdDays += x.feedBirdDays; dead += x.dead; culled += x.culled; lossBirds += x.lossBirds; unvalued += x.unvalued
    if (x.batch.status === 'active') aliveTotal += x.alive
  }
  if (includeShared) {
    for (const [k, v] of shared) { if (k === TRAY_LABEL && trayMode !== 'registado') continue; addTo(catMap, k, v) }
    farm.costsNoTray += sharedNoTray
    if (trayMode === 'registado') farm.tray += sharedTrayRecorded
  }
  const totals = econ(farm)
  const revenue = price !== null ? farm.good * price : null
  const lossEggs = price !== null ? farm.broken * price : 0
  const result = revenue !== null ? revenue - totals.total : null
  const feedCost = catMap.get(FEED) ?? 0
  const gPerBirdDay = feedBirdDays > 0 ? (feedKg * 1000) / feedBirdDays : null
  const kgPerDozen = feedKg > 0 && farm.good > 0 ? feedKg / (farm.eggs / 12) : null

  // ───── Custo de um favo e de um ovo ─────
  const perFavo = farm.good > 0 ? [...catMap.entries()].map(([name, value]) => ({ name, value: r2((value / farm.good) * eps) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value) : []
  const unit = {
    cost_per_egg: totals.costPerGood === null ? null : r3(totals.costPerGood),
    cost_per_favo: totals.costPerGood === null ? null : r2(totals.costPerGood * eps),
    price_per_egg: price, price_per_favo: price === null ? null : r2(price * eps),
    margin_per_egg: price !== null && totals.costPerGood !== null ? r3(price - totals.costPerGood) : null,
    margin_per_favo: price !== null && totals.costPerGood !== null ? r2((price - totals.costPerGood) * eps) : null,
    per_favo: perFavo,
  }
  const breakEven = {
    price_per_egg: unit.cost_per_egg, price_per_favo: unit.cost_per_favo,
    rate: totals.breakEvenRate === null ? null : r1(totals.breakEvenRate), rate_actual: totals.rate === null ? null : r1(totals.rate),
    slack_pts: totals.breakEvenRate !== null && totals.rate !== null ? r1(totals.rate - totals.breakEvenRate) : null,
  }

  // ───── Lotes ─────
  const batchRows = rows.map((x) => {
    const e = econ(x.core)
    const recentFrom = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10)
    const recent = x.history.filter((h) => h.date >= recentFrom && h.date <= today && h.alive > 0)
    const rate7 = recent.length ? (recent.reduce((s, h) => s + h.eggs, 0) / recent.reduce((s, h) => s + h.alive, 0)) * 100 : null
    const target = x.batch.hatch && x.lastEggDay ? interpolateStd(x.batch.standards, daysBetween(x.batch.hatch, x.lastEggDay)) : null
    const rev = price !== null ? x.core.good * price : null
    const active = x.batch.status === 'active'
    const when: BreakEvenWhen | null = active ? daysToBreakEven({ today, hatchDate: x.batch.hatch, history: x.history, standards: x.batch.standards, breakEvenRate: e.breakEvenRate }) : null
    return {
      id: x.batch.id, code: x.batch.code, genetics: x.batch.genetics, status: x.batch.status, age_days: x.ageDays, alive: x.alive,
      eggs: x.core.eggs, broken_pct: x.core.eggs > 0 ? r1((x.core.broken / x.core.eggs) * 100) : null,
      rate: e.rate === null ? null : r1(e.rate), rate_7d: rate7 === null ? null : r1(rate7), target_rate: target === null ? null : r1(target),
      cost_per_egg: e.costPerGood === null ? null : r3(e.costPerGood), costs: r2(e.total),
      revenue: rev === null ? null : r2(rev), result: rev === null ? null : r2(rev - e.total),
      break_even_rate: e.breakEvenRate === null ? null : r1(e.breakEvenRate), when, history_days: x.history.length, has_hatch: Boolean(x.batch.hatch), has_curve: x.batch.standards.length > 1,
      // Produção do lote (página Produção → Poedeiras).
      initial: x.batch.birds, dead_total: x.deadTotal, mortality_pct: x.batch.birds > 0 ? r2((x.deadTotal / x.batch.birds) * 100) : null,
      dead_period: x.dead, broken: x.core.broken, good: x.core.good,
      feed_g_bird_day: x.feedBirdDays > 0 ? Math.round((x.feedKg * 1000) / x.feedBirdDays) : null, feed_kg: r1(x.feedKg),
      last_record: x.lastEggDay, stale_days: x.lastEggDay ? Math.max(0, daysBetween(x.lastEggDay, today)) : null,
    }
  }).filter((b) => b.eggs > 0 || b.costs > 0 || b.status === 'active')
    .sort((a, b) => (a.result ?? 0) - (b.result ?? 0))

  // ───── Previsão (lotes ativos) ─────
  const active = rows.filter((x) => x.batch.status === 'active' && x.alive > 0)
  const forecasts = active.map((x) => ({ x, f: forecastBatch({ today, alive: x.alive, hatchDate: x.batch.hatch, history: x.history, mortalityPerDay: x.mortPerDay, standards: x.batch.standards, horizon }) }))
  const okF = forecasts.filter((y) => y.f.ok)
  const skipped = forecasts.filter((y) => !y.f.ok).map((y) => ({ code: y.x.batch.code, reason: y.f.reason as string }))
  const byDate = new Map<string, { eggs: number; low: number; high: number; alive: number }>()
  for (const { f } of okF) for (const d of f.days) { const g = byDate.get(d.date) ?? { eggs: 0, low: 0, high: 0, alive: 0 }; g.eggs += d.eggs; g.low += d.low; g.high += d.high; g.alive += d.alive; byDate.set(d.date, g) }
  const fDays = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, g]) => ({ date, ...g }))
  const fEggs = fDays.reduce((s, d) => s + d.eggs, 0)
  const band = totalBand(fEggs, Math.sqrt(okF.reduce((s, y) => s + y.f.noise ** 2, 0)), okF.reduce((s, y) => s + y.f.systematic, 0))
  const brokenShare = totals.brokenShare
  const fGood = fEggs * (1 - brokenShare)
  const fBirdDays = fDays.reduce((s, d) => s + d.alive, 0)
  const fCostNoTray = totals.costPerBirdDay !== null ? totals.costPerBirdDay * fBirdDays : null
  const fTray = trayMode === 'sem_custo' ? 0 : trayMode === 'estimado' ? (fGood / eps) * (trayCostSet as number) : fGood * totals.trayPerGood
  const fRevenue = price !== null ? fGood * price : null
  const fResult = fRevenue !== null && fCostNoTray !== null ? fRevenue - fCostNoTray - fTray : null
  const histByDate = new Map<string, number>()
  for (const x of active) for (const h of x.history.slice(-21)) histByDate.set(h.date, (histByDate.get(h.date) ?? 0) + h.eggs)
  const histSeries = [...histByDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-21).map(([date, eggs]) => ({ date, eggs }))
  const last7 = histSeries.slice(-7).reduce((s, h) => s + h.eggs, 0)
  const next7 = fDays.slice(0, 7).reduce((s, d) => s + d.eggs, 0)
  const confidenceRank = { alta: 3, media: 2, baixa: 1 } as const
  const worstConf = okF.length ? okF.map((y) => y.f.confidence as 'alta' | 'media' | 'baixa').sort((a, b) => confidenceRank[a] - confidenceRank[b])[0] : null
  const forecast = {
    ok: okF.length > 0, reason: okF.length ? null : skipped[0]?.reason ?? (active.length ? 'Sem dados suficientes.' : 'Não há lotes de poedeiras ativos.'),
    skipped, horizon, method: okF.length ? (okF.every((y) => y.f.method === 'curva') ? 'curva' : okF.some((y) => y.f.method === 'curva') ? 'misto' : 'recente') : null,
    confidence: worstConf, curve_ended: okF.some((y) => y.f.curve_ended),
    eggs: band, good_eggs: Math.round(fGood), favos_needed: Math.ceil(fGood / eps),
    revenue: fRevenue === null ? null : r2(fRevenue), costs: fCostNoTray === null ? null : { no_tray: r2(fCostNoTray), tray: r2(fTray), total: r2(fCostNoTray + fTray) },
    result: fResult === null ? null : r2(fResult), feed_kg: gPerBirdDay !== null ? Math.round((gPerBirdDay * fBirdDays) / 1000) : null,
    last7_eggs: last7, next7_eggs: next7, trend_pct: last7 > 0 && next7 > 0 ? r1(((next7 - last7) / last7) * 100) : null,
    days: fDays.map((d) => ({ date: d.date, eggs: d.eggs, low: d.low, high: d.high })), history: histSeries,
  }

  // ───── E se...? ─────
  const sensitivity: { key: string; label: string; result: number; delta: number }[] = []
  if (price !== null && farm.good > 0 && result !== null) {
    const scenario = (key: string, label: string, o: { price?: number; feed?: number; rateAdd?: number; broken?: number; tray?: number }) => {
      const rate = totals.rate
      const eggsMul = o.rateAdd !== undefined && rate ? Math.max(0, (rate + o.rateAdd) / rate) : 1
      const eggs = farm.eggs * eggsMul
      const broken = farm.broken * eggsMul * (o.broken ?? 1)
      const good = Math.max(0, eggs - broken)
      const tray = (trayMode === 'estimado' ? (good / eps) * (trayCostSet as number) : trayMode === 'registado' ? farm.tray * (good / farm.good) : 0) * (o.tray ?? 1)
      const costs = farm.costsNoTray - feedCost + feedCost * (o.feed ?? 1) + tray
      const res = good * price * (o.price ?? 1) - costs
      sensitivity.push({ key, label, result: r2(res), delta: r2(res - result) })
    }
    scenario('price_up', 'Preço do ovo sobe 10%', { price: 1.1 })
    scenario('price_down', 'Preço do ovo desce 10%', { price: 0.9 })
    if (feedCost > 0) { scenario('feed_up', 'Ração fica 10% mais cara', { feed: 1.1 }); scenario('feed_down', 'Ração fica 10% mais barata', { feed: 0.9 }) }
    if (totals.rate !== null && totals.rate > 5) { scenario('rate_up', 'Postura sobe 5 pontos', { rateAdd: 5 }); scenario('rate_down', 'Postura desce 5 pontos', { rateAdd: -5 }) }
    if (farm.broken > 0) scenario('broken_half', 'Ovos partidos reduzidos para metade', { broken: 0.5 })
    if (farm.tray > 0) scenario('tray_up', 'Favo fica 20% mais caro', { tray: 1.2 })
  }

  // ───── Leitura para decidir ─────
  const insights: Insight[] = []
  if (revenue !== null && result !== null && revenue > 0) {
    const margin = (result / revenue) * 100
    insights.push(margin >= 20 ? { tone: 'good', title: `Lucro estimado de ${money(result)} (margem ${int(margin)}%)`, text: 'Os ganhos cobrem os custos com folga neste período.' }
      : margin >= 0 ? { tone: 'warn', title: `Margem apertada: ${int(margin)}%`, text: `Sobram ${money(result)}. Um pequeno aumento de custos já dá prejuízo.` }
      : { tone: 'bad', title: `Prejuízo estimado de ${money(Math.abs(result))}`, text: 'Os custos do período são maiores do que o valor dos ovos vendáveis.' })
  }
  if (price !== null && unit.cost_per_egg !== null && unit.margin_per_egg !== null) {
    insights.push(unit.margin_per_egg >= 0
      ? { tone: 'good', title: `Cada favo custa ${money(unit.cost_per_favo as number)} e vende-se a ${money(unit.price_per_favo as number)}`, text: `Sobram ${money(unit.margin_per_favo as number)} por favo de ${eps} ovos.` }
      : { tone: 'bad', title: `Cada favo custa ${money(unit.cost_per_favo as number)} e vende-se a ${money(unit.price_per_favo as number)}`, text: `Perde-se ${money(Math.abs(unit.margin_per_favo as number))} por favo. O preço mínimo para não perder é ${money(unit.cost_per_favo as number)} por favo.` })
  }
  if (trayMode === 'sem_custo' && farm.good > 0) insights.push({ tone: 'info', title: 'O custo do favo ainda não está incluído', text: 'Defina o custo do favo (botão “Preços e favo”) para o custo por ovo ficar completo.' })
  else if (farm.tray > 0 && totals.total > 0) insights.push({ tone: 'info', title: `O favo pesa ${int((farm.tray / totals.total) * 100)}% dos custos`, text: trayMode === 'estimado' ? `Estimado em ${money((trayCostSet as number) / eps)} por ovo (${money(trayCostSet as number)} por favo de ${eps}). Se reutiliza favos, indique o custo por utilização.` : 'Calculado com os custos de favos/embalagem registados no período.' })
  if (breakEven.rate !== null && breakEven.rate_actual !== null && breakEven.slack_pts !== null) {
    insights.push(breakEven.rate > 100 ? { tone: 'bad', title: 'Ao preço atual os custos não se cobrem nem com 100% de postura', text: 'Reveja o preço de venda ou os custos por ave.' }
      : breakEven.slack_pts < 0 ? { tone: 'bad', title: `Postura de ${dec(breakEven.rate_actual)}% abaixo do mínimo de ${dec(breakEven.rate)}%`, text: 'Para cobrir os custos ao preço atual o bando precisa de pôr mais do que isto.' }
      : breakEven.slack_pts < 5 ? { tone: 'warn', title: `Pouca folga na postura: ${dec(breakEven.slack_pts)} pontos`, text: `Postura ${dec(breakEven.rate_actual)}% contra um mínimo de ${dec(breakEven.rate)}%.` }
      : { tone: 'good', title: `Folga de ${dec(breakEven.slack_pts)} pontos na postura`, text: `Postura ${dec(breakEven.rate_actual)}% contra um mínimo de ${dec(breakEven.rate)}% para cobrir os custos.` })
  }
  if (farm.eggs > 0) {
    const bp = (farm.broken / farm.eggs) * 100
    if (bp > 3) insights.push({ tone: bp > 5 ? 'bad' : 'warn', title: `Ovos partidos: ${dec(bp)}%`, text: `${int(farm.broken)} ovos${price !== null ? ` (${money(lossEggs)})` : ''} perdidos no período. Vale a pena rever a recolha, os ninhos e o transporte.` })
  }
  for (const b of batchRows) {
    if (b.rate_7d !== null && b.target_rate !== null && b.target_rate - b.rate_7d >= 5) insights.push({ tone: 'warn', title: `Lote ${b.code}: postura ${dec(b.rate_7d)}% contra ${dec(b.target_rate)}% do padrão`, text: 'Está abaixo da curva da linhagem. Veja sanidade, ração, água e ambiente.' })
  }
  if (batchRows.length >= 2) {
    const withResult = batchRows.filter((b) => b.result !== null)
    const worst = withResult[0], best = withResult[withResult.length - 1]
    if (worst && worst.result !== null && worst.result < 0) insights.push({ tone: 'bad', title: `Lote ${worst.code} dá prejuízo de ${money(Math.abs(worst.result))}`, text: best && best.id !== worst.id && best.result !== null ? `O melhor é o ${best.code}, com ${money(best.result)}.` : 'Compare com os outros lotes.' })
  }
  for (const b of batchRows) {
    const w = b.when
    if (!w) continue
    if (w.status === 'abaixo_ja') insights.push({ tone: 'bad', title: `Lote ${b.code} já está abaixo do ponto de equilíbrio`, text: 'A postura recente não cobre os custos do lote. Avalie corrigir a causa ou substituir o lote.' })
    else if (w.status === 'previsto' && w.days <= 90) insights.push({ tone: 'warn', title: `Lote ${b.code} deve deixar de compensar por volta de ${dmy(w.date)} (${w.days} dias)`, text: 'Estimativa pela curva da linhagem. Serve para planear a substituição com tempo.' })
  }
  if (feedCost > 0 && totals.total > 0 && feedCost / totals.total > 0.7) insights.push({ tone: 'warn', title: `Ração pesa ${int((feedCost / totals.total) * 100)}% dos custos`, text: 'É o custo que mais mexe no resultado: compare fornecedores e a ração por dúzia de ovos.' })
  if (forecast.ok && forecast.trend_pct !== null && Math.abs(forecast.trend_pct) >= 5) insights.push({ tone: forecast.trend_pct < 0 ? 'warn' : 'info', title: `Previsão: ${forecast.trend_pct < 0 ? 'menos' : 'mais'} ${int(Math.abs(forecast.trend_pct))}% de ovos nos próximos 7 dias`, text: `${int(next7)} ovos previstos contra ${int(last7)} nos últimos 7 dias registados.` })

  // ───── Avisos sobre os dados ─────
  const warnings: string[] = []
  if (price === null) warnings.push('Falta o preço do ovo: sem ele não há valor, lucro nem ponto de equilíbrio.')
  if (price !== null && unvalued > 0) warnings.push(`${int(unvalued)} ave(s) perdida(s) sem valor definido (defina o valor da galinha ou o custo por ave do lote).`)
  if (!includeShared && sharedTotal > 0 && !batchFilter) warnings.push(`${money(sharedTotal)} em custos sem lote ficam de fora. Ative “Incluir custos sem lote” para os somar.`)
  for (const b of batchRows) if (b.status === 'active' && !b.has_hatch) warnings.push(`Lote ${b.code}: sem data de nascimento, a previsão não segue a curva da linhagem.`)
  for (const b of batchRows) if (b.status === 'active' && b.has_hatch && !b.has_curve) warnings.push(`Lote ${b.code}: a linhagem não tem curva de postura preenchida (Configuração → Padrões das linhagens).`)
  for (const s of skipped) warnings.push(`Lote ${s.code}: ${s.reason}`)

  // ───── Séries para os gráficos ─────
  const dates: string[] = []
  for (let d = from, guard = 0; d <= to && guard < 400; d = addDays(d, 1), guard++) dates.push(d)
  const at = (d: string) => dayAgg.get(d)
  const series = {
    dates,
    eggs: dates.map((d) => at(d)?.eggs ?? 0),
    alive: dates.map((d) => at(d)?.alive ?? 0),
    broken: dates.map((d) => at(d)?.broken ?? 0),
    rate: dates.map((d) => { const v = at(d); return v && v.alive > 0 ? r1((v.eggs / v.alive) * 100) : null }),
    feed_kg: dates.map((d) => r1(at(d)?.feed ?? 0)),
    water_l: dates.map((d) => r1(at(d)?.water ?? 0)),
    deaths: dates.map((d) => at(d)?.dead ?? 0),
  }
  const curves = rows.filter((x) => x.curve.length > 0).map((x) => ({ id: x.batch.id, code: x.batch.code, status: x.batch.status, points: x.curve }))

  return {
    range: { from, to, days: daysBetween(from, to) + 1 }, today,
    prices: { egg_price: price, eggs_per_tray: eps, tray_cost: trayCostSet, layer_bird_value: prices.layer_bird_value },
    tray: { mode: trayMode, recorded: r2(trayRecorded), per_egg: totals.trayPerGood > 0 ? r3(totals.trayPerGood) : 0 },
    totals: {
      batches: batchRows.length, alive: aliveTotal, eggs: farm.eggs, broken: farm.broken, good: farm.good, favos: Math.floor(farm.good / eps),
      broken_pct: farm.eggs > 0 ? r1((farm.broken / farm.eggs) * 100) : null, rate: totals.rate === null ? null : r1(totals.rate),
      revenue: revenue === null ? null : r2(revenue), result: result === null ? null : r2(result),
      margin_pct: revenue && result !== null ? r1((result / revenue) * 100) : null,
      costs: { total: r2(totals.total), no_tray: r2(farm.costsNoTray), tray: r2(farm.tray), by_category: listOf(catMap) },
      losses: { eggs: r2(lossEggs), birds: r2(lossBirds), total: r2(lossEggs + lossBirds), birds_dead: dead, birds_culled: culled, birds_unvalued: unvalued },
      feed: { kg: r1(feedKg), g_per_bird_day: gPerBirdDay === null ? null : Math.round(gPerBirdDay), kg_per_dozen: kgPerDozen === null ? null : r2(kgPerDozen) },
    },
    unit, break_even: breakEven, shared: { total: r2(sharedTotal), included: includeShared, by_category: listOf(shared) },
    batches: batchRows, forecast, sensitivity, insights: insights.slice(0, 9), warnings, series, curves,
  }
}

export type LayersAnalysis = ReturnType<typeof analyseLayers>
export type { Forecast }