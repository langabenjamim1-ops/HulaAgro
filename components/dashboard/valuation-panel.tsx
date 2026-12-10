'use client'

import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowLeftRight, CalendarDays, Check, CheckCircle2, ChevronDown, Coins, Info, Layers, Lightbulb, RotateCcw, Scale, Tag, TrendingDown, TrendingUp, Wallet, XCircle } from 'lucide-react'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'

export type Service = 'all' | 'layers' | 'broilers' | 'breeders'
export type PriceKey = 'egg_price' | 'broiler_price_kg' | 'layer_bird_value'
export type Prices = Record<PriceKey, number | null>

export const SERVICE_LABELS: Record<Service, string> = {
  all: 'Todas as produções',
  layers: 'Postura (ovos)',
  broilers: 'Corte (frangos)',
  breeders: 'Reprodução',
}

// ───────────────────────── Filtros ─────────────────────────
export type Preset = '7' | '14' | '30' | '90' | 'month' | 'custom'
export type Filters = { preset: Preset; from: string; to: string; batch: string | null; compare: boolean }

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function presetRange(preset: Exclude<Preset, 'custom'>) {
  const today = new Date()
  const to = isoLocal(today)
  if (preset === 'month') return { from: isoLocal(new Date(today.getFullYear(), today.getMonth(), 1)), to }
  const start = new Date(today)
  start.setDate(start.getDate() - (Number(preset) - 1))
  return { from: isoLocal(start), to }
}
export const defaultFilters = (): Filters => ({ preset: '30', ...presetRange('30'), batch: null, compare: false })
export function valuationUrl(filters: Filters) {
  const query = new URLSearchParams({ from: filters.from, to: filters.to })
  if (filters.batch) query.set('batch', filters.batch)
  if (filters.compare) query.set('compare', '1')
  return `/api/dashboard/valuation?${query.toString()}`
}

// ───────────────────────── Dados ─────────────────────────
type CategoryAmount = { name: string; value: number }
type SegmentData = {
  batches: number
  costs: { total: number; by_category: CategoryAmount[] }
  counts: { eggs_collected: number; eggs_broken: number; birds_dead: number; birds_culled: number; birds_unvalued: number; weight_gain_kg: number; weight_gain_batches: number; weight_gain_missing: number }
  gains: { eggs: number; weight: number; total: number }
  losses: { birds: number; eggs: number; total: number }
  daily: { gains: number[]; losses: number[]; costs: number[] }
  missing: { gains: PriceKey[]; losses: PriceKey[] }
}
type Brief = { gains: number; losses: number; costs: number }

export type ValuationData = {
  days: number
  from: string
  to: string
  dates: string[]
  batch: string | null
  batches: { id: string; code: string; type: string; status: string }[]
  prices: Prices
  prices_table_missing: boolean
  segments: Record<'layers' | 'broilers' | 'breeders', SegmentData>
  unassigned: { total: number; by_category: CategoryAmount[]; daily: number[] }
  previous: { from: string; to: string; segments: Record<'layers' | 'broilers' | 'breeders', Brief>; unassigned: number } | null
  broilers: { weight: { biomass_kg: number; avg_g: number | null; batches_without_weight: number } }
}

type Props = {
  data: ValuationData | null
  loading: boolean
  error: string | null
  service: Service
  filters: Filters
  onFilters: (filters: Filters) => void
  /** Devolve a mensagem de erro, ou null se gravou. */
  onSavePrices: (prices: Prices) => Promise<string | null>
  /** O período vem da barra fixa do painel: esconde os botões de datas daqui. */
  followsBar?: boolean
}

const PRICE_LABELS: Record<PriceKey, string> = {
  egg_price: 'preço do ovo',
  broiler_price_kg: 'preço do kg de frango vivo',
  layer_bird_value: 'valor da galinha poedeira',
}
const TYPE_LABELS: Record<string, string> = { layers: 'Postura', broilers: 'Corte', breeders: 'Reprodução' }
const COLORS = { gain: '#34472D', loss: '#C65353', cost: '#637C45', net: '#292F29', brand: '#34472D' }
const CATEGORY_COLORS = ['#34472D', '#637C45', '#A88952', '#4E6439', '#C65353', '#737B72']

const round = (value: number) => Math.round(value * 100) / 100
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const number = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (value: number) => `MZN ${number(value, 2)}`
const moneyShort = (value: number) => (Math.abs(value) >= 1_000_000 ? `MZN ${number(value / 1_000_000, 2)} M` : money(value))
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' })
const change = (current: number, previous: number | null | undefined) => (previous && previous !== 0 ? ((current - previous) / Math.abs(previous)) * 100 : null)
const card = 'rounded-xl border border-[#E5E8E2] bg-white p-5'
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

/** Junta os segmentos do serviço escolhido. Em "Todas as produções" somam-se os três tipos e os custos sem lote. */
function build(data: ValuationData, service: Service) {
  const segments = service === 'all' ? Object.values(data.segments) : [data.segments[service]]
  const costMap = new Map<string, number>()
  const addCats = (items: CategoryAmount[]) => items.forEach((item) => costMap.set(item.name, (costMap.get(item.name) || 0) + item.value))
  segments.forEach((segment) => addCats(segment.costs.by_category))
  if (service === 'all') addCats(data.unassigned.by_category)

  const size = data.dates.length
  const column = (pick: (segment: SegmentData) => number[], extra?: number[]) => Array.from({ length: size }, (_, i) => segments.reduce((total, segment) => total + (pick(segment)[i] || 0), 0) + (extra?.[i] || 0))
  const counts = segments.reduce((acc, { counts: c }) => ({
    eggs_collected: acc.eggs_collected + c.eggs_collected, eggs_broken: acc.eggs_broken + c.eggs_broken,
    birds_dead: acc.birds_dead + c.birds_dead, birds_culled: acc.birds_culled + c.birds_culled, birds_unvalued: acc.birds_unvalued + c.birds_unvalued,
    weight_gain_kg: acc.weight_gain_kg + c.weight_gain_kg, weight_gain_batches: acc.weight_gain_batches + c.weight_gain_batches, weight_gain_missing: acc.weight_gain_missing + c.weight_gain_missing,
  }), { eggs_collected: 0, eggs_broken: 0, birds_dead: 0, birds_culled: 0, birds_unvalued: 0, weight_gain_kg: 0, weight_gain_batches: 0, weight_gain_missing: 0 })

  const gains = { eggs: sum(segments.map((s) => s.gains.eggs)), weight: sum(segments.map((s) => s.gains.weight)) }
  const losses = { birds: sum(segments.map((s) => s.losses.birds)), eggs: sum(segments.map((s) => s.losses.eggs)) }
  const costsTotal = sum(segments.map((s) => s.costs.total)) + (service === 'all' ? data.unassigned.total : 0)

  let previous: (Brief & { result: number }) | null = null
  if (data.previous) {
    const keys = (service === 'all' ? ['layers', 'broilers', 'breeders'] : [service]) as ('layers' | 'broilers' | 'breeders')[]
    const p = { gains: sum(keys.map((k) => data.previous!.segments[k].gains)), losses: sum(keys.map((k) => data.previous!.segments[k].losses)), costs: sum(keys.map((k) => data.previous!.segments[k].costs)) + (service === 'all' ? data.previous.unassigned : 0) }
    previous = { ...p, result: p.gains - p.costs }
  }

  return {
    counts, gains: { ...gains, total: gains.eggs + gains.weight }, losses: { ...losses, total: losses.birds + losses.eggs },
    costsTotal, categories: [...costMap.entries()].map(([name, value]) => ({ name, value })).filter((item) => item.value > 0).sort((a, b) => b.value - a.value),
    daily: { gains: column((s) => s.daily.gains), losses: column((s) => s.daily.losses), costs: column((s) => s.daily.costs, service === 'all' ? data.unassigned.daily : undefined) },
    missingGains: [...new Set(segments.flatMap((s) => s.missing.gains))], missingLosses: [...new Set(segments.flatMap((s) => s.missing.losses))],
    outsideCosts: service === 'all' ? 0 : data.unassigned.total, previous,
  }
}

/** Cálculo partilhado com o painel principal (ganhos, custos e séries diárias por tipo de produção). */
export { build as buildValuation }

const parsePrice = (text: string) => { const clean = text.trim().replace(',', '.'); if (!clean) return { value: null as number | null, ok: true }; const n = Number(clean); return Number.isFinite(n) && n >= 0 ? { value: n, ok: true } : { value: null, ok: false } }
const toText = (value: number | null) => (value === null ? '' : String(value).replace('.', ','))

/** Variação da 2.ª metade do período face à 1.ª. Null se a 1.ª metade não tem valor para comparar. */
function trend(values: number[]) {
  const half = Math.floor(values.length / 2)
  const first = sum(values.slice(0, half)), last = sum(values.slice(half))
  return first > 0 ? ((last - first) / first) * 100 : null
}

type Tone = 'good' | 'warn' | 'bad' | 'info'
type Insight = { tone: Tone; title: string; text: string }
const TONE_STYLE: Record<Tone, { box: string; icon: string; label: string; Icon: typeof Info }> = {
  good: { box: 'bg-[#E6F2E3]', icon: 'text-[#2F6B2A]', label: '', Icon: CheckCircle2 },
  warn: { box: 'bg-[#FBF0D5]', icon: 'text-[#8A6100]', label: 'Atenção', Icon: AlertTriangle },
  bad: { box: 'bg-[#FBE5E3]', icon: 'text-[#A32B20]', label: 'Crítico', Icon: XCircle },
  info: { box: 'bg-[#F1F3EF]', icon: 'text-[#556B3A]', label: '', Icon: Lightbulb },
}

// ───────────────────────── Peças visuais ─────────────────────────
function Chip({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return <button type="button" aria-pressed={active} aria-label={label} onClick={onClick} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${focusRing} ${active ? 'border-transparent bg-primary text-white' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`}>{active && <Check className="h-3.5 w-3.5" />}{children}</button>
}

function Delta({ value, upIsGood, title }: { value: number | null; upIsGood: boolean; title: string }) {
  if (value === null || Math.abs(value) < 1) return null
  const good = (value > 0) === upIsGood
  return <span title={title} className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${good ? 'bg-[#EDF2E8] text-[#34472D]' : 'bg-[#FBF2F1] text-[#C65353]'}`}>{value > 0 ? '▲' : '▼'} {number(Math.abs(value))}%</span>
}

function Spark({ id, values, color }: { id: string; values: number[]; color: string }) {
  const rows = values.map((value, i) => ({ i, value }))
  return <div className="h-10 w-full" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.28} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
    <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} dot={false} />
  </AreaChart></ResponsiveContainer></div>
}

function Kpi({ id, title, value, valueClass, icon, sub, note, series, color, delta, upIsGood, deltaTitle }: {
  id: string; title: string; value: string; valueClass?: string; icon: React.ReactNode; iconClass?: string; sub: string; note?: string; series: number[]; color: string; delta: number | null; upIsGood: boolean; deltaTitle: string
}) {
  return <article className={`${card} flex flex-col !p-4 transition-colors hover:border-[#637C45]/40`}>
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-medium uppercase leading-snug tracking-wider text-[#737B72]">{title}</p>
      <div className="shrink-0 text-[#737B72] [&>svg]:h-4 [&>svg]:w-4">{icon}</div>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-2"><p className={`text-2xl font-semibold leading-none tracking-tight tabular-nums ${valueClass || 'text-[#292F29]'}`}>{value}</p><Delta value={delta} upIsGood={upIsGood} title={deltaTitle} /></div>
    <div className="mt-3 border-t border-[#E5E8E2] pt-2">
      <p className="text-xs text-[#737B72]">{sub}</p>
      {note && <p className="mt-1 text-xs text-amber-700">{note}</p>}
    </div>
    <div className="mt-auto pt-3"><Spark id={id} values={series} color={color} /></div>
  </article>
}

const axis = { fontSize: 11, fill: CHART_COLORS.tick }
const compactTick = (v: number) => (Math.abs(v) >= 1000 ? `${number(v / 1000, 1)}k` : String(v))
const tooltipStyle = { borderRadius: 8, border: '1px solid #E5E8E2', fontSize: 12, boxShadow: '0 2px 8px rgba(41,47,41,0.06)' }

export default function ValuationPanel({ data, loading, error, service, filters, onFilters, onSavePrices, followsBar = false }: Props) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Record<PriceKey, string>>({ egg_price: '', broiler_price_kg: '', layer_bird_value: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const view = useMemo(() => (data ? build(data, service) : null), [data, service])

  const openForm = () => {
    setForm({ egg_price: toText(data?.prices.egg_price ?? null), broiler_price_kg: toText(data?.prices.broiler_price_kg ?? null), layer_bird_value: toText(data?.prices.layer_bird_value ?? null) })
    setFormError(null)
    setEditing(true)
  }
  const save = async () => {
    const parsed = (Object.keys(form) as PriceKey[]).map((key) => ({ key, ...parsePrice(form[key]) }))
    if (parsed.some((item) => !item.ok)) return setFormError('Indique apenas números iguais ou maiores que 0 (por exemplo 12,5).')
    setSaving(true); setFormError(null)
    const message = await onSavePrices(Object.fromEntries(parsed.map((item) => [item.key, item.value])) as Prices)
    setSaving(false)
    if (message) setFormError(message)
    else setEditing(false)
  }

  // Filtros
  const today = isoLocal(new Date())
  const setPreset = (preset: Exclude<Preset, 'custom'>) => onFilters({ ...filters, preset, ...presetRange(preset) })
  const setDate = (key: 'from' | 'to', value: string) => {
    if (!value) return
    const next = { ...filters, preset: 'custom' as Preset, [key]: value }
    if (next.from > next.to) { if (key === 'from') next.to = next.from; else next.from = next.to }
    onFilters(next)
  }
  const isDefault = (followsBar || filters.preset === '30') && !filters.batch && !filters.compare
  const batchOptions = (data?.batches ?? []).filter((b) => service === 'all' || b.type === service)
  const selectedBatch = data?.batches.find((b) => b.id === filters.batch)

  // Gráficos: a partir de 45 dias agrupa por semana para continuar legível.
  const days = data?.dates.length ?? 0
  const bucket = days > 45 ? 7 : 1
  const chartData = useMemo(() => {
    if (!data || !view) return []
    let running = 0
    const rows = data.dates.map((date, i) => {
      const net = view.daily.gains[i] - view.daily.costs[i]
      running += net
      return { day: shortDate(date), Ganhos: view.daily.gains[i], Perdas: view.daily.losses[i], Custos: view.daily.costs[i], Líquido: net, Acumulado: running }
    })
    if (bucket === 1) return rows.map((r) => ({ ...r, Ganhos: round(r.Ganhos), Perdas: round(r.Perdas), Custos: round(r.Custos), Líquido: round(r.Líquido), Acumulado: round(r.Acumulado) }))
    const grouped: typeof rows = []
    for (let i = 0; i < rows.length; i += bucket) {
      const part = rows.slice(i, i + bucket)
      grouped.push({ day: part[0].day, Ganhos: round(sum(part.map((r) => r.Ganhos))), Perdas: round(sum(part.map((r) => r.Perdas))), Custos: round(sum(part.map((r) => r.Custos))), Líquido: round(sum(part.map((r) => r.Líquido))), Acumulado: round(part[part.length - 1].Acumulado) })
    }
    return grouped
  }, [data, view, bucket])
  const hasChart = chartData.some((row) => row.Ganhos > 0 || row.Perdas > 0 || row.Custos > 0)

  const pricesNeeded = new Set<PriceKey>([...(view?.missingGains ?? []), ...(view?.missingLosses ?? [])])
  const missingText = [...pricesNeeded].map((key) => PRICE_LABELS[key]).join(', ')
  const dim = loading && data ? 'opacity-60 transition-opacity' : ''
  const result = view ? view.gains.total - view.costsTotal : 0
  const layerLike = service === 'layers' || service === 'breeders'
  const goodEggs = view ? Math.max(0, view.counts.eggs_collected - view.counts.eggs_broken) : 0
  const netDaily = view ? view.daily.gains.map((g, i) => g - view.daily.costs[i]) : []
  const compareOn = Boolean(view?.previous)
  const vsLabel = compareOn ? 'face ao período anterior' : 'segunda metade do período face à primeira'
  const dGains = view ? (view.previous ? change(view.gains.total, view.previous.gains) : trend(view.daily.gains)) : null
  const dLosses = view ? (view.previous ? change(view.losses.total, view.previous.losses) : trend(view.daily.losses)) : null
  const dCosts = view ? (view.previous ? change(view.costsTotal, view.previous.costs) : trend(view.daily.costs)) : null
  const dResult = view?.previous ? change(result, view.previous.result) : null
  const empty = Boolean(view) && view!.gains.total === 0 && view!.losses.total === 0 && view!.costsTotal === 0 && view!.counts.eggs_collected === 0 && view!.counts.birds_dead + view!.counts.birds_culled === 0
  const roi = view && view.costsTotal > 0 && view.gains.total > 0 ? view.gains.total / view.costsTotal : null

  // Leitura automática: só regras com dados suficientes; limiares são referências habituais, não metas do sistema.
  const insights = useMemo<Insight[]>(() => {
    if (!data || !view) return []
    const list: Insight[] = []
    const { gains, losses, costsTotal, counts } = view
    if (gains.total > 0) {
      const margin = ((gains.total - costsTotal) / gains.total) * 100
      list.push(margin >= 20 ? { tone: 'good', title: `Margem de ${number(margin)}%`, text: `Os ganhos cobrem os custos com folga (${money(gains.total - costsTotal)} de resultado).` }
        : margin >= 0 ? { tone: 'warn', title: `Margem apertada: ${number(margin)}%`, text: 'Os ganhos mal cobrem os custos. Um pequeno aumento de custos já dá prejuízo.' }
        : { tone: 'bad', title: `Prejuízo estimado de ${money(Math.abs(gains.total - costsTotal))}`, text: 'Os custos do período são maiores do que os ganhos valorizados.' })
    } else if (costsTotal > 0 && view.missingGains.length === 0) list.push({ tone: 'warn', title: 'Custos sem ganhos valorizados', text: 'Há custos no período mas nenhum ganho calculado. Confirme os registos de produção e as pesagens.' })
    if (view.previous && view.previous.result !== 0) {
      const pct = change(gains.total - costsTotal, view.previous.result)
      if (pct !== null && Math.abs(pct) >= 5) list.push({ tone: pct > 0 ? 'good' : 'warn', title: `Resultado ${pct > 0 ? 'melhor' : 'pior'} ${number(Math.abs(pct))}%`, text: `Face ao período anterior (${money(view.previous.result)}).` })
    }
    const price = data.prices.egg_price
    if (layerLike && goodEggs > 0 && costsTotal > 0 && price) {
      const perEgg = costsTotal / goodEggs
      list.push(perEgg <= price ? { tone: 'good', title: `Cada ovo custa ${money(perEgg)}`, text: `Vende-se a ${money(price)}: sobram ${money(price - perEgg)} por ovo.` }
        : { tone: 'bad', title: `Cada ovo custa ${money(perEgg)}`, text: `O preço definido é ${money(price)}: perde-se ${money(perEgg - price)} por ovo.` })
    }
    if (counts.eggs_collected > 0) {
      const rate = (counts.eggs_broken / counts.eggs_collected) * 100
      list.push(rate > 5 ? { tone: 'bad', title: `Ovos partidos: ${number(rate, 1)}%`, text: 'Acima do habitual. Vale a pena rever a recolha, os ninhos e o transporte.' }
        : rate > 3 ? { tone: 'warn', title: `Ovos partidos: ${number(rate, 1)}%`, text: 'Perto do limite habitual (cerca de 3%). Convém acompanhar.' }
        : { tone: 'good', title: `Ovos partidos: ${number(rate, 1)}%`, text: 'Dentro do habitual.' })
    }
    const feed = view.categories.find((c) => c.name === 'Ração')
    if (feed && costsTotal > 0 && feed.value / costsTotal > 0.7) list.push({ tone: 'warn', title: `Ração pesa ${number((feed.value / costsTotal) * 100)}% dos custos`, text: 'É a categoria que mais mexe no resultado: compare fornecedores e a conversão alimentar.' })
    if (losses.total > 0 && gains.total + losses.total > 0) {
      const share = (losses.total / (gains.total + losses.total)) * 100
      if (share >= 10) list.push({ tone: 'warn', title: `Perdas valem ${number(share)}% do valor produzido`, text: `${number(counts.birds_dead + counts.birds_culled)} aves e ${number(counts.eggs_broken)} ovos perdidos no período.` })
    }
    const costTrend = trend(view.daily.costs), gainTrend = trend(view.daily.gains)
    if (costTrend !== null && costTrend >= 15) list.push({ tone: 'warn', title: `Custos a subir (${number(costTrend)}%)`, text: 'A segunda metade do período custou mais do que a primeira.' })
    if (gainTrend !== null && gainTrend <= -15) list.push({ tone: 'warn', title: `Ganhos a descer (${number(Math.abs(gainTrend))}%)`, text: 'A segunda metade do período valorizou menos do que a primeira.' })
    const active = netDaily.map((value, i) => ({ value, i })).filter((item) => view.daily.gains[item.i] > 0 || view.daily.costs[item.i] > 0)
    if (active.length >= 3) {
      const best = active.reduce((a, b) => (b.value > a.value ? b : a)), worst = active.reduce((a, b) => (b.value < a.value ? b : a))
      list.push({ tone: 'info', title: `Melhor dia: ${shortDate(data.dates[best.i])}`, text: `Resultado do dia ${money(best.value)}. O pior foi ${shortDate(data.dates[worst.i])} (${money(worst.value)}).` })
    }
    return list.slice(0, 6)
  }, [data, view, layerLike, goodEggs, netDaily])

  const totalCats = view ? sum(view.categories.map((c) => c.value)) : 0
  const resultTone = result >= 0 ? COLORS.gain : COLORS.loss
  const inputCls = `h-8 rounded-lg border border-[#E5E8E2] bg-white px-3 text-xs font-medium text-[#292F29] ${focusRing}`

  return <section aria-label="Custos e valorização" className="space-y-5">
    {/* Barra de filtros */}
    <div className="z-10 -mx-1 rounded-xl border border-[#E5E8E2] bg-white/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/90 md:sticky" style={{ top: 'var(--dash-bar-h, 3.5rem)' }}>
      {!followsBar && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Período">
        <CalendarDays className="mr-1 h-4 w-4 text-[#737B72]" aria-hidden="true" />
        {([['7', '7 dias'], ['14', '14 dias'], ['30', '30 dias'], ['90', '90 dias'], ['month', 'Este mês']] as [Exclude<Preset, 'custom'>, string][]).map(([key, label]) => <Chip key={key} active={filters.preset === key} onClick={() => setPreset(key)}>{label}</Chip>)}
        <Chip active={filters.preset === 'custom'} onClick={() => onFilters({ ...filters, preset: 'custom' })}>Personalizado</Chip>
        {filters.preset === 'custom' && <span className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="vp-from">Data inicial</label><input id="vp-from" type="date" value={filters.from} max={filters.to} onChange={(e) => setDate('from', e.target.value)} className={inputCls} />
          <span className="text-xs text-[#737B72]">até</span>
          <label className="sr-only" htmlFor="vp-to">Data final</label><input id="vp-to" type="date" value={filters.to} min={filters.from} max={today} onChange={(e) => setDate('to', e.target.value)} className={inputCls} />
        </span>}
      </div>}
      <div className={`${followsBar ? '' : 'mt-2.5 '}flex flex-wrap items-center gap-2`}>
        <Layers className="mr-1 h-4 w-4 text-[#737B72]" aria-hidden="true" />
        <label className="sr-only" htmlFor="vp-batch">Lote</label>
        <select id="vp-batch" value={filters.batch ?? ''} onChange={(e) => onFilters({ ...filters, batch: e.target.value || null })} className={`${inputCls} max-w-[16rem] truncate pr-7`}>
          <option value="">Todos os lotes</option>
          {batchOptions.map((b) => <option key={b.id} value={b.id}>{b.code} · {TYPE_LABELS[b.type] || b.type}{b.status !== 'active' ? ' (terminado)' : ''}</option>)}
        </select>
        <button type="button" role="switch" aria-checked={filters.compare} onClick={() => onFilters({ ...filters, compare: !filters.compare })} className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${focusRing} ${filters.compare ? 'border-primary/30 bg-[#EDF2E8] text-[#34472D]' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`}>
          <ArrowLeftRight className="h-3.5 w-3.5" />Comparar período
          <span className={`relative inline-block h-4 w-7 rounded-full transition ${filters.compare ? 'bg-primary' : 'bg-[#D0D6CB]'}`}><span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${filters.compare ? 'left-3.5' : 'left-0.5'}`} /></span>
        </button>
        <span className="ml-auto flex items-center gap-2">
          {!isDefault && <button type="button" onClick={() => onFilters(followsBar ? { ...filters, batch: null, compare: false } : defaultFilters())} className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#737B72] transition-colors hover:bg-[#EDF2E8] hover:text-[#292F29] ${focusRing}`}><RotateCcw className="h-3.5 w-3.5" />Repor</button>}
          <button type="button" onClick={() => (editing ? setEditing(false) : openForm())} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E8E2] bg-white px-3 text-xs font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8] ${focusRing}`}><Tag className="h-3.5 w-3.5" />Definir preços</button>
        </span>
      </div>
      <p className="mt-2 text-xs text-[#737B72]" aria-live="polite">
        <span className="font-semibold text-[#292F29]">{SERVICE_LABELS[service]}</span> · {data ? `${longDate(data.from)} a ${longDate(data.to)} (${data.days} ${data.days === 1 ? 'dia' : 'dias'})` : 'a carregar…'} · {selectedBatch ? `Lote ${selectedBatch.code}` : 'Todos os lotes'}{data?.previous ? ` · vs ${shortDate(data.previous.from)} a ${shortDate(data.previous.to)}` : ''}
      </p>
      {loading && <div className="absolute inset-x-4 bottom-0 h-0.5 overflow-hidden rounded-full bg-[#F1F3EE]" aria-hidden="true"><div className="h-full w-1/3 animate-pulse rounded-full bg-primary" /></div>}
    </div>

    {editing && <div className={card}>
      <h3 className="font-heading text-base font-semibold text-[#292F29]">Preços de referência</h3>
      <p className="mt-1 text-xs text-[#737B72]">Usados só para valorizar ganhos e perdas no painel. Deixe em branco o que não quiser usar. Valores em MZN.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {([['egg_price', 'Preço do ovo', 'Por ovo'], ['broiler_price_kg', 'Preço do kg de frango vivo', 'Por kg'], ['layer_bird_value', 'Valor de uma galinha poedeira', 'Por ave (se o lote não tiver custo por ave)']] as [PriceKey, string, string][]).map(([key, label, hint]) =>
          <label key={key} className="block text-sm font-medium text-[#292F29]">{label}<input inputMode="decimal" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} placeholder="0,00" className="mt-1 h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /><span className="mt-1 block text-xs font-normal text-[#737B72]">{hint}</span></label>)}
      </div>
      {formError && <p role="alert" className="mt-3 rounded-lg bg-[#FBF2F1] px-3 py-2 text-sm text-[#C65353]">{formError}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={saving} onClick={save} className={`rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60 ${focusRing}`}>{saving ? 'A guardar…' : 'Guardar preços'}</button>
        <button type="button" disabled={saving} onClick={() => setEditing(false)} className={`rounded-lg border border-[#E5E8E2] px-4 py-2 text-sm font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8] ${focusRing}`}>Cancelar</button>
      </div>
    </div>}

    {error && <div role="alert" className="rounded-xl border border-[#EABFBC] bg-[#FBF2F1] p-4 text-sm text-[#C65353]">{error}</div>}
    {data?.prices_table_missing && <div className="rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] p-3 text-sm text-[#9A5B13]">Falta criar a tabela de preços. Execute o ficheiro <strong>05_farm_prices.sql</strong> no Supabase (SQL Editor) para poder guardar preços.</div>}

    {!data && loading && <div className="grid gap-4 xl:grid-cols-4" aria-busy="true"><div className={`${card} h-64 animate-pulse bg-[#F8F9F6] xl:col-span-2 xl:row-span-2`} />{[0, 1, 2, 3].map((i) => <div key={i} className={`${card} h-48 animate-pulse bg-[#F8F9F6]`} />)}</div>}

    {data && view && <div className={`space-y-5 ${dim}`}>
      {pricesNeeded.size > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] px-4 py-3 text-sm text-[#9A5B13]"><span>Falta definir: {missingText}. Os valores que dependem deles ficam de fora.</span><button type="button" onClick={openForm} className="font-semibold underline">Definir preços</button></div>}
      {empty && <div className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-5 py-8 text-center"><p className="font-semibold text-[#292F29]">Sem registos neste período</p><p className="mt-1 text-sm text-[#737B72]">Experimente alargar o período{filters.batch ? ', escolher “Todos os lotes”' : ''} ou registar produção e custos.</p></div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Cartão principal: resultado */}
        <article className="relative overflow-hidden rounded-xl border border-[#34472D]/20 bg-[#EDF2E8]/45 p-5 sm:col-span-2 xl:row-span-2">
          <div className="flex flex-wrap items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: resultTone }}><Scale className="h-4 w-4" /></span><p className="text-sm font-semibold text-[#292F29]">Resultado estimado</p><Delta value={dResult} upIsGood title="Face ao período anterior" /></div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl" style={{ color: resultTone }}>{moneyShort(result)}</p>
          <p className="mt-2 text-sm text-[#737B72]">Ganhos {moneyShort(view.gains.total)} − custos {moneyShort(view.costsTotal)}{view.gains.total > 0 ? ` · margem ${number((result / view.gains.total) * 100)}%` : ''}</p>
          {view.missingGains.length > 0 && <p className="mt-1 text-xs text-amber-700">Parcial: faltam preços definidos.</p>}
          <div className="mt-4" style={{ height: 170 }} aria-label="Resultado acumulado ao longo do período" role="img">
            {!hasChart ? <div className="flex h-full items-center justify-center rounded-lg bg-white/80 text-sm text-[#737B72]">Sem valores neste período.</div>
              : <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <defs><linearGradient id="hero-acc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={resultTone} stopOpacity={0.25} /><stop offset="100%" stopColor={resultTone} stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis hide domain={['auto', 'auto']} />
                <ReferenceLine y={0} stroke="#E5E8E2" strokeDasharray="4 4" />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [money(Number(value)), 'Acumulado']} />
                <Area type="monotone" dataKey="Acumulado" stroke={resultTone} strokeWidth={2} fill="url(#hero-acc)" isAnimationActive={false} dot={false} />
              </AreaChart></ResponsiveContainer>}
          </div>
          <p className="mt-1 text-xs text-[#737B72]">Resultado acumulado{bucket > 1 ? ' (por semana)' : ''}</p>
        </article>

        <Kpi id="k-gain" title="Ganhos em valorização" icon={<TrendingUp className="h-4 w-4" />} color={COLORS.gain} series={view.daily.gains} delta={dGains} upIsGood deltaTitle={vsLabel}
          value={view.gains.total > 0 || view.missingGains.length === 0 ? moneyShort(view.gains.total) : '—'} valueClass="text-[#34472D]"
          sub={service === 'broilers' ? (view.counts.weight_gain_batches > 0 ? `Ganho de peso: ${number(view.counts.weight_gain_kg, 1)} kg` : 'Precisa de 2 pesagens por lote') : service === 'all' ? `Ovos ${money(view.gains.eggs)} · Peso ${money(view.gains.weight)}` : `${number(goodEggs)} ovos bons (sem partidos)`}
          note={service === 'broilers' && view.counts.weight_gain_missing > 0 ? `${view.counts.weight_gain_missing} lote(s) sem pesagens suficientes` : undefined} />
        <Kpi id="k-loss" title="Perdas em valorização" icon={<TrendingDown className="h-4 w-4" />} color={COLORS.loss} series={view.daily.losses} delta={dLosses} upIsGood={false} deltaTitle={vsLabel}
          value={view.losses.total > 0 || view.missingLosses.length === 0 ? moneyShort(view.losses.total) : '—'} valueClass="text-[#C65353]"
          sub={`${number(view.counts.birds_dead + view.counts.birds_culled)} aves mortas ou descartadas${service !== 'broilers' ? ` · ${number(view.counts.eggs_broken)} ovos partidos` : ''}`}
          note={view.counts.birds_unvalued > 0 ? `${number(view.counts.birds_unvalued)} ave(s) sem valor definido` : undefined} />
        <Kpi id="k-cost" title="Custos do período" icon={<Wallet className="h-4 w-4" />} color={COLORS.cost} series={view.daily.costs} delta={dCosts} upIsGood={false} deltaTitle={vsLabel}
          value={moneyShort(view.costsTotal)}
          sub={layerLike && goodEggs > 0 ? `${money(view.costsTotal / goodEggs)} por ovo bom` : view.categories[0] ? `Maior: ${view.categories[0].name} (${number((view.categories[0].value / view.costsTotal) * 100)}%)` : 'Sem custos registados'}
          note={view.outsideCosts > 0 ? `${money(view.outsideCosts)} em custos sem lote ficam de fora` : undefined} />
        <Kpi id="k-roi" title="Retorno por MZN gasto" icon={<Coins className="h-4 w-4" />} color={COLORS.brand} series={netDaily} delta={null} upIsGood deltaTitle=""
          value={roi !== null ? `MZN ${number(roi, 2)}` : '—'} valueClass={roi !== null && roi < 1 ? 'text-[#C65353]' : undefined}
          sub={roi !== null ? (roi >= 1 ? 'Cada MZN 1 gasto devolve este valor em ganhos' : 'Abaixo de 1: os custos superam os ganhos') : 'Precisa de ganhos e custos no período'} />
      </div>

      {view.previous && data.previous && <article className={card}>
        <h3 className="font-heading text-base font-semibold text-[#292F29]">Período atual vs anterior</h3>
        <p className="mt-1 text-xs text-[#737B72]">{shortDate(data.from)} a {shortDate(data.to)} comparado com {shortDate(data.previous.from)} a {shortDate(data.previous.to)}</p>
        <div className="mt-3 overflow-x-auto rounded-lg border border-[#E5E8E2]"><table className="w-full min-w-[420px] text-sm"><thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60"><tr className="text-left text-xs font-semibold text-[#737B72]"><th className="px-4 py-2.5">Indicador</th><th className="px-4 py-2.5 text-right">Atual</th><th className="px-4 py-2.5 text-right">Anterior</th><th className="px-4 py-2.5 text-right">Variação</th></tr></thead><tbody className="divide-y divide-[#E5E8E2]">
          {([['Ganhos', view.gains.total, view.previous.gains, true], ['Perdas', view.losses.total, view.previous.losses, false], ['Custos', view.costsTotal, view.previous.costs, false], ['Resultado', result, view.previous.result, true]] as [string, number, number, boolean][]).map(([label, cur, prev, upGood]) => { const pct = change(cur, prev); const good = pct !== null && (pct > 0) === upGood; return <tr key={label} className="transition-colors hover:bg-[#F8F9F6]"><td className="px-4 py-2.5 font-medium text-[#292F29]">{label}</td><td className="px-4 py-2.5 text-right tabular-nums text-[#292F29]">{money(cur)}</td><td className="px-4 py-2.5 text-right tabular-nums text-[#737B72]">{money(prev)}</td><td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${pct === null || Math.abs(pct) < 1 ? 'text-[#737B72]' : good ? 'text-[#34472D]' : 'text-[#C65353]'}`}>{pct === null ? '—' : `${pct > 0 ? '▲' : '▼'} ${number(Math.abs(pct))}%`}</td></tr> })}
        </tbody></table></div>
      </article>}

      <div className="grid gap-4 xl:grid-cols-3">
        <article className={`${card} xl:col-span-2`}>
          <h3 className="font-heading text-base font-semibold text-[#292F29]">Ganhos, perdas e custos {bucket > 1 ? 'por semana' : 'por dia'}</h3>
          <p className="mt-1 text-xs text-[#737B72]">Barras em MZN; a linha é o resultado (ganhos − custos)</p>
          <div className="mt-3" style={{ height: 300 }}>
            {!hasChart ? <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#E5E8E2] bg-[#F8F9F6] px-4 text-center text-sm text-[#737B72]">Sem valores neste período.</div>
              : <ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={{ stroke: '#E5E8E2' }} minTickGap={14} />
                <YAxis width={48} tick={axis} tickLine={false} axisLine={false} tickFormatter={compactTick} />
                <ReferenceLine y={0} stroke="#E5E8E2" />
                <Tooltip cursor={{ fill: CHART_COLORS.area, fillOpacity: 0.6 }} contentStyle={tooltipStyle} formatter={(value, name) => [money(Number(value)), String(name)]} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Ganhos" fill={COLORS.gain} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
                <Bar dataKey="Perdas" fill={COLORS.loss} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
                <Bar dataKey="Custos" fill={COLORS.cost} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
                <Line type="monotone" dataKey="Líquido" name="Resultado" stroke={COLORS.net} strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart></ResponsiveContainer>}
          </div>
        </article>

        <article className={card}>
          <h3 className="font-heading text-base font-semibold text-[#292F29]">Para onde vai o dinheiro</h3>
          <p className="mt-1 text-xs text-[#737B72]">Custos por categoria</p>
          {view.categories.length === 0 ? <div className="mt-3 flex h-[260px] items-center justify-center rounded-lg border border-dashed border-[#E5E8E2] bg-[#F8F9F6] px-4 text-center text-sm text-[#737B72]">Sem custos registados neste período.</div> : <>
            <div className="relative mx-auto mt-2 h-[170px] w-[170px]">
              <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={view.categories} dataKey="value" nameKey="name" innerRadius={54} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive={false}>{view.categories.map((item, i) => <Cell key={item.name} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [money(Number(value)), String(name)]} /></PieChart></ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] text-[#737B72]">Total</span><span className="text-sm font-semibold tabular-nums text-[#292F29]">{moneyShort(totalCats)}</span></div>
            </div>
            <ul className="mt-3 space-y-2">{view.categories.slice(0, 6).map((item, i) => <li key={item.name} className="text-xs"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 font-medium text-[#292F29]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />{item.name}</span><span className="tabular-nums text-[#737B72]">{money(item.value)} · {number((item.value / totalCats) * 100)}%</span></div><div className="mt-1 h-1.5 rounded-full bg-[#F1F3EE]"><div className="h-1.5 rounded-full" style={{ width: `${(item.value / totalCats) * 100}%`, background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} /></div></li>)}</ul>
          </>}
        </article>
      </div>

      <article className={card}>
        <h3 className="font-heading text-base font-semibold text-[#292F29]">Análise do período</h3>
        {insights.length === 0 ? <p className="mt-3 text-sm text-[#737B72]">Ainda não há dados suficientes para tirar conclusões. Registe produção, custos e defina os preços.</p>
          : <ul className="mt-3 divide-y divide-[#E5E8E2] border-t border-[#E5E8E2] text-sm">{insights.map((item) => { const style = TONE_STYLE[item.tone]; return <li key={item.title} className="grid gap-x-6 gap-y-1 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_5rem]"><p className="font-medium text-[#292F29]">{item.title}</p><p className="text-[#737B72]">{item.text}</p><p className={`font-medium md:text-right ${style.icon}`}>{style.label}</p></li> })}</ul>}
      </article>

      <details className="group rounded-xl border border-[#E5E8E2] bg-white px-5 py-4 text-sm text-[#292F29]">
        <summary className={`flex cursor-pointer list-none items-center gap-2 rounded font-semibold ${focusRing}`}>Notas de cálculo<ChevronDown className="ml-auto h-4 w-4 transition group-open:rotate-180" /></summary>
        <dl className="mt-3 divide-y divide-[#E5E8E2] border-t border-[#E5E8E2] text-[#737B72]">
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Ganhos (postura)</dt><dd>Ovos recolhidos menos partidos, vezes o preço do ovo. Nas reprodutoras usa-se o mesmo preço.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Ganhos (corte)</dt><dd>(última pesagem do período − pesagem de partida) × aves vivas × preço do kg. É valorização do lote, não uma venda registada.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Perdas</dt><dd>Ovos partidos × preço do ovo, mais as aves mortas ou descartadas, ao custo por ave do lote (ou valor da galinha). No corte, último peso médio × preço do kg.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Custos</dt><dd>Soma dos custos do período. Em Postura ou Corte só entram custos ligados a lotes desse tipo; com um lote escolhido, só os desse lote. Os custos sem lote só aparecem em “Todas as produções” com “Todos os lotes”.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Resultado</dt><dd>Ganhos − custos. As perdas já ficam fora dos ganhos, por isso não se subtraem outra vez.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Retorno por MZN gasto</dt><dd>Ganhos ÷ custos.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Setas ▲▼</dt><dd>Com a comparação ligada, comparam com o período anterior de igual duração; sem ela, comparam a segunda metade do período com a primeira. Acima de 45 dias, os gráficos agrupam por semana.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Análise do período</dt><dd>Regras simples sobre estes números; os limiares (por exemplo 3% de ovos partidos) são referências habituais, não metas do sistema.</dd></div>
        </dl>
      </details>
    </div>}
  </section>
}