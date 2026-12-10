'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Activity, AlertCircle, AlertTriangle, ArrowRight, BarChart3, Bell, Bird, Building2, CalendarDays, ChevronDown, ClipboardList, Droplets, Egg, HeartPulse, Info, Layers, Menu, PieChart as PieIcon, Plus, RefreshCw, Scale, Settings, ShoppingCart, Sprout, TrendingUp, Truck, Wallet, Wheat, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts'
import { TimelineChart } from '@/components/charts/timeline-chart'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'
import { MetricChart } from '@/components/dashboard/metric-chart'
import { ChartCard, Delta, EmptyNote, KpiTile, RangeBar, Section, addDaysIso, rangeFor, type Range } from '@/components/dashboard/dash-ui'
import { DonutBreakdown, HeroKpi, Panel, Segmented, TOOLTIP_STYLE, initialsOf, timeAgo } from '@/components/dashboard/dashboard-widgets'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import Sidebar from '@/components/sidebar/sidebar'
import AmbienceLivePanel from '@/components/dashboard/ambience-live-panel'
import WialonMapPanel from '@/components/wialon/wialon-map-panel'
import LayersAnalysisPanel from '@/components/dashboard/layers-analysis-panel'
import ValuationPanel, { SERVICE_LABELS, buildValuation, defaultFilters, valuationUrl, type Filters, type Prices, type Service, type ValuationData } from '@/components/dashboard/valuation-panel'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import { getSupabaseClient } from '@/lib/supabase/client'
import { criterionById, gradesTotal, readCriterionId, readGrades } from '@/lib/classification'

type Row = Record<string, unknown>
type DashTab = 'overview' | 'operations' | 'finance' | 'fleet'
type Summary = { batches: Row[]; production: Row[]; management: Row[]; classifications: Row[]; daily: Row[]; costs: Row[]; nutrition: Row[]; alerts: Row[]; lastDay: Row[] }
type ClassStat = { key: string; label: string; quantity: number; value: number; pricedUnits: number }

const emptySummary: Summary = { batches: [], production: [], management: [], classifications: [], daily: [], costs: [], nutrition: [], alerts: [], lastDay: [] }
const KPI_ICON_CLASS = 'text-[#737B72]'
const DASHBOARD_CARD_CLASS = ''
const COST_LABELS: Record<string, string> = { feed: 'Ração', health: 'Sanidade', operational: 'Operacional', personnel: 'Pessoal', utilities: 'Serviços', other: 'Outros' }
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const numeric = (value: unknown) => Number(value) || 0
const dateOf = (row: Row) => String(row.record_date || '').slice(0, 10)
const classificationDateOf = (row: Row) => String(row.classification_date || '').slice(0, 10)
const sumBy = (rows: Row[], field: string) => rows.reduce((sum, row) => sum + numeric(row[field]), 0)
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
const number = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const previousDay = (date: string) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - 1); return localDate(d) }
const asArray = (value: unknown): Row[] => (Array.isArray(value) ? value : [])

const quickActions = [
  { name: 'Novo lote', href: '/modules/batches/create', icon: Bird },
  { name: 'Registar produção', href: '/modules/production', icon: Egg },
  { name: 'Registar manejo', href: '/modules/daily-management', icon: ClipboardList },
  { name: 'Registar custo', href: '/modules/costs', icon: Wallet },
  { name: 'Comprar ração', href: '/modules/purchases', icon: ShoppingCart },
  { name: 'Ver relatórios', href: '/modules/analysis', icon: BarChart3 },
]

const alertRank: Record<string, number> = { critical: 0, warning: 1, info: 2 }
const alertStyle: Record<string, { label: string; dot: string; icon: typeof Info; tone: string; tint: string }> = {
  critical: { label: 'Crítico', dot: 'bg-critical', icon: AlertCircle, tone: 'text-critical', tint: 'bg-critical-tint' },
  warning: { label: 'Aviso', dot: 'bg-warning', icon: AlertTriangle, tone: 'text-warning', tint: 'bg-warning-tint' },
  info: { label: 'Informação', dot: 'bg-info', icon: Info, tone: 'text-info', tint: 'bg-info-tint' },
}

// ───────── Funções puras (mesma lógica de antes, extraídas para servirem também o período anterior) ─────────
const SERVICE_ORDER: Service[] = ['all', 'layers', 'broilers', 'breeders']
const SERVICE_SHORT: Record<Service, string> = { all: 'Todas', layers: 'Postura', broilers: 'Corte', breeders: 'Reprodução' }
const PERIOD_LABELS: Record<string, string> = { '1D': 'Hoje', '5D': 'Últimos 5 dias', '1M': 'Últimos 30 dias', '3M': 'Últimos 90 dias', '6M': 'Últimos 180 dias', '1A': 'Últimos 365 dias', ALL: 'Todos os registos' }

const normalizeSummary = (summary: Partial<Summary>): Summary => ({
  batches: asArray(summary.batches), production: asArray(summary.production), management: asArray(summary.management), classifications: asArray(summary.classifications), daily: asArray(summary.daily),
  costs: asArray(summary.costs), nutrition: asArray(summary.nutrition), alerts: asArray(summary.alerts), lastDay: asArray(summary.lastDay),
})

function scopeSummary(data: Summary, service: Service): Summary {
  if (service === 'all') return data
  const typeOfBatch: Record<string, string> = {}
  for (const batch of data.batches) typeOfBatch[String(batch.id)] = String(batch.bird_type || '')
  const inScope = (row: Row) => typeOfBatch[String(row.batch_id)] === service
  return {
    ...data,
    batches: data.batches.filter((row) => String(row.bird_type || '') === service),
    production: data.production.filter(inScope), management: data.management.filter(inScope), daily: data.daily.filter(inScope), costs: data.costs.filter(inScope),
    classifications: data.classifications.filter((row) => String(row.bird_type || '') === service),
    nutrition: data.nutrition.filter(inScope), lastDay: data.lastDay.filter(inScope),
  }
}

function datesBetween(from: string, to: string) {
  const dates: string[] = []
  for (let d = from, guard = 0; d <= to && guard < 1500; d = addDaysIso(d, 1), guard++) dates.push(d)
  return dates
}

type SeriesPoint = { date: string; value: number | null }
function buildSeries(scoped: Summary, dates: string[]) {
  const sumMap = (rows: Row[], field: string) => { const map = new Map<string, number>(); for (const row of rows) { const d = dateOf(row); if (d) map.set(d, (map.get(d) || 0) + numeric(row[field])) } return map }
  const eggs = sumMap(scoped.production, 'eggs_produced'), prodDead = sumMap(scoped.production, 'mortality_count'), dailyDead = sumMap(scoped.daily, 'mortality_count')
  const managementWater = sumMap(scoped.management, 'water_consumption_liters')
  const nutrition = sumMap(scoped.nutrition, 'consumption_kg'), prodFeed = sumMap(scoped.production, 'feed_consumption')
  const nutritionDates = new Set(scoped.nutrition.map(dateOf))
  const pick = (map: Map<string, number>, d: string) => (map.has(d) ? map.get(d)! : null)
  return {
    ovos: dates.map((date): SeriesPoint => ({ date, value: pick(eggs, date) || null })),
    mortes: dates.map((date): SeriesPoint => ({ date, value: Math.max(prodDead.get(date) || 0, dailyDead.get(date) || 0) || null })),
    // Nutrição, se houver registos nesse dia; senão a ração registada no formulário do lote (sem somar as duas).
    ração: dates.map((date): SeriesPoint => ({ date, value: (nutritionDates.has(date) ? nutrition.get(date) : prodFeed.get(date)) || null })),
    águaManejo: dates.map((date): SeriesPoint => ({ date, value: managementWater.get(date) || null })),
  }
}

const sumPoints = (points: SeriesPoint[]) => points.reduce((total, point) => total + (point.value ?? 0), 0)
const feedText = (kg: number) => (kg >= 1000 ? { value: number(kg / 1000, 1), unit: 't' } : { value: number(kg, 1), unit: 'kg' })

export default function DashboardClient() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [dashTab, setDashTab] = useState<DashTab>('overview')
  const [alertsExpanded, setAlertsExpanded] = useState(false)
  const [data, setData] = useState<Summary>(emptySummary)
  const [loading, setLoading] = useState(true)
  const [refetching, setRefetching] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [range, setRange] = useState<Range>(() => rangeFor('1M'))
  const barRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const [service, setService] = useState<Service>('all')
  const [filters, setFilters] = useState<Filters>(() => defaultFilters())
  const [valuation, setValuation] = useState<ValuationData | null>(null)
  const [valuationLoading, setValuationLoading] = useState(true)
  const [valuationError, setValuationError] = useState<string | null>(null)
  const [compare, setCompare] = useState(false)
  const [prevData, setPrevData] = useState<Summary | null>(null)
  const [prevLoading, setPrevLoading] = useState(false)
  const [distTab, setDistTab] = useState<'production' | 'costs'>('production')
  const [identity, setIdentity] = useState<{ name: string | null; farm: string | null }>({ name: null, farm: null })

  // Nome do utilizador e da exploração a partir da sessão já autenticada (sem novas rotas nem alterações à base de dados).
  useEffect(() => {
    let cancelled = false
    const clean = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
    void (async () => {
      try {
        const { data: { session } } = await getSupabaseClient().auth.getSession()
        const user = session?.user
        if (!user || cancelled) return
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>
        setIdentity({ name: clean(meta.full_name) ?? clean(meta.name) ?? clean(user.email?.split('@')[0]), farm: clean(meta.farm_name) })
      } catch { /* o cabeçalho continua sem identidade */ }
    })()
    return () => { cancelled = true }
  }, [])

  // Pede à API desde o início do período escolhido (mínimo 7 dias, que os indicadores semanais precisam).
  const weekAgo = localDate(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000))
  const fetchFrom = range.from < weekAgo ? range.from : weekAgo
  useEffect(() => {
    let cancelled = false
    setRefetching(true)
    getClientJson<Partial<Summary>>(`/api/dashboard/summary?from=${fetchFrom}&to=${range.to}`, reloadKey > 0 ? 0 : undefined)
      .then((summary) => { if (!cancelled) setData({
        batches: asArray(summary.batches), production: asArray(summary.production), management: asArray(summary.management), classifications: asArray(summary.classifications), daily: asArray(summary.daily),
        costs: asArray(summary.costs), nutrition: asArray(summary.nutrition), alerts: asArray(summary.alerts), lastDay: asArray(summary.lastDay),
      }) })
      .catch((error) => console.error('Falha ao carregar o resumo do painel:', error))
      .finally(() => { if (!cancelled) { setLoading(false); setRefetching(false) } })
    return () => { cancelled = true }
  }, [fetchFrom, range.to, reloadKey])

  // A barra de filtros fixa pode quebrar em várias linhas; mede-se a altura para o filtro da valorização não a cobrir.
  useEffect(() => {
    const bar = barRef.current, main = mainRef.current
    if (!bar || !main) return
    const apply = () => main.style.setProperty('--dash-bar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    setValuationLoading(true)
    getClientJson<ValuationData>(valuationUrl(filters))
      .then((result) => { if (!cancelled) { setValuation(result); setValuationError(null) } })
      .catch((error) => { if (!cancelled) setValuationError(error instanceof Error ? error.message : 'Falha ao carregar custos e valorização.') })
      .finally(() => { if (!cancelled) setValuationLoading(false) })
    return () => { cancelled = true }
  }, [filters])

  // Se o lote escolhido não é do tipo de serviço selecionado, volta a "Todos os lotes".
  useEffect(() => {
    if (!filters.batch || service === 'all' || !valuation) return
    const batch = valuation.batches.find((item) => item.id === filters.batch)
    if (batch && batch.type !== service) setFilters((current) => ({ ...current, batch: null }))
  }, [service, valuation, filters.batch])

  const savePrices = async (prices: Prices) => {
    try {
      const response = await fetch('/api/dashboard/valuation', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prices) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) return String(body?.error || 'Não foi possível guardar os preços.')
      invalidateClientData('/api/dashboard/valuation')
      const fresh = await getClientJson<ValuationData>(valuationUrl(filters), 0)
      setValuation(fresh)
      return null
    } catch {
      return 'Não foi possível guardar os preços. Tente outra vez.'
    }
  }

  // Depois de guardar o preço do ovo na análise de postura, a valorização lê os valores novos.
  const refreshValuation = () => { invalidateClientData('/api/dashboard/valuation'); setFilters((current) => ({ ...current })) }
  const selectedBatchType = filters.batch ? valuation?.batches.find((item) => item.id === filters.batch)?.type ?? null : null

  // Serviço escolhido: só entram lotes (e registos de lotes) desse tipo de ave. Custos sem lote só aparecem em "Todos".
  const scoped = useMemo<Summary>(() => scopeSummary(data, service), [data, service])

  // Os três tipos de produção estão sempre disponíveis (Postura, Corte e Reprodução), mais "Todas".
  const serviceOptions = SERVICE_ORDER

  const classificationStats = useMemo(() => {
    const records = scoped.classifications.filter((row) => {
      const date = classificationDateOf(row)
      return date && date >= range.from && date <= range.to
    })
    const classes = new Map<string, ClassStat>()
    let totalUnits = 0
    let pricedUnits = 0
    let totalValue = 0

    for (const row of records) {
      const grades = readGrades(row.classification_details)
      totalUnits += numeric(row.total_birds) || gradesTotal(grades)
      const criterionId = readCriterionId(row.classification_details)
      const criterion = criterionById(criterionId)
      const typeLabel = row.classification_type === 'eggs' ? 'Ovos' : 'Aves'

      for (const grade of grades) {
        const key = `${String(row.classification_type)}:${criterionId ?? 'other'}:${grade.name}`
        const label = `${criterion?.label ?? typeLabel} · ${grade.name}`
        const item = classes.get(key) ?? { key, label, quantity: 0, value: 0, pricedUnits: 0 }
        item.quantity += grade.quantity
        if (grade.price !== undefined) {
          const value = grade.quantity * grade.price
          item.value += value
          item.pricedUnits += grade.quantity
          pricedUnits += grade.quantity
          totalValue += value
        }
        classes.set(key, item)
      }
    }

    const hasPrices = pricedUnits > 0
    const classRows = [...classes.values()]
      .sort((a, b) => hasPrices ? b.value - a.value || b.quantity - a.quantity : b.quantity - a.quantity)
      .slice(0, 8)

    return { classificationCount: records.length, totalUnits, pricedUnits, totalValue, hasPrices, classes: classRows }
  }, [scoped.classifications, range.from, range.to])

  const metrics = useMemo(() => {
    const today = localDate()
    const activeBatches = scoped.batches.filter((row) => row.status === 'active')
    const activeBirds = sumBy(activeBatches, 'alive_count')
    // Poedeiras e reprodutoras contribuem para a taxa de postura.
    const layerBirds = service === 'all' ? sumBy(activeBatches.filter((row) => ['layers', 'breeders'].includes(String(row.bird_type || '').toLowerCase())), 'alive_count') || activeBirds : activeBirds

    // Produção: se hoje ainda não há registos, mostra o último dia com registos.
    const allProduction = [...scoped.production, ...scoped.lastDay]
    const hasToday = scoped.production.some((row) => dateOf(row) === today)
    const refDate = hasToday ? today : allProduction.map(dateOf).filter(Boolean).sort().pop() || today
    const isToday = refDate === today
    const prevDate = previousDay(refDate)

    const prodOn = (date: string) => scoped.production.filter((row) => dateOf(row) === date)
    const dailyOn = (date: string) => scoped.daily.filter((row) => dateOf(row) === date)
    const refProduction = allProduction.filter((row) => dateOf(row) === refDate)
    const prevProduction = prodOn(prevDate)
    const hasPrev = prevProduction.length > 0

    const eggs = sumBy(refProduction, 'eggs_produced')
    const prevEggs = hasPrev ? sumBy(prevProduction, 'eggs_produced') : null
    const rate = layerBirds > 0 ? (eggs / layerBirds) * 100 : 0
    const prevRate = hasPrev && layerBirds > 0 ? (sumBy(prevProduction, 'eggs_produced') / layerBirds) * 100 : null

    // A mortalidade pode estar registada na produção e na gestão diária: usa-se o maior dos dois valores por dia para não contar a mesma ave duas vezes.
    const mortalityOn = (date: string) => Math.max(sumBy(allProduction.filter((row) => dateOf(row) === date), 'mortality_count'), sumBy(dailyOn(date), 'mortality_count'))
    const mortality = mortalityOn(refDate)
    const prevMortality = hasPrev ? mortalityOn(prevDate) : null
    const weekDates = Array.from({ length: 7 }, (_, index) => { const d = new Date(); d.setDate(d.getDate() - index); return localDate(d) })
    const weekMortality = weekDates.reduce((sum, date) => sum + mortalityOn(date), 0)
    const weekMortalityRate = activeBirds > 0 ? (weekMortality / activeBirds) * 100 : 0

    const costsOn = (date: string) => sumBy(scoped.costs.filter((row) => dateOf(row) === date), 'amount')
    const todayCosts = costsOn(today)
    const yesterdayCosts = scoped.costs.some((row) => dateOf(row) === previousDay(today)) ? costsOn(previousDay(today)) : null
    const weekStart = weekDates[weekDates.length - 1]
    const weekCosts = sumBy(scoped.costs.filter((row) => dateOf(row) >= weekStart), 'amount')

    return { activeBirds, refDate, isToday, eggs, prevEggs, rate, prevRate, mortality, prevMortality, weekMortality, weekMortalityRate, todayCosts, yesterdayCosts, weekCosts, hasProduction: refProduction.length > 0 }
  }, [scoped, service])

  // Primeiro dia com registos (para o "Tudo" e para o campo "De").
  const earliest = useMemo(() => {
    const dates = [...data.production, ...data.nutrition, ...data.daily, ...data.management].map(dateOf).filter(Boolean).sort()
    return dates[0] ?? null
  }, [data])
  const effectiveFrom = range.preset === 'ALL' ? earliest || range.to : range.from

  // Séries diárias do período escolhido (somadas por data uma só vez, para continuar rápido com 1 ano ou mais).
  const dates = useMemo(() => datesBetween(effectiveFrom, range.to), [effectiveFrom, range.to])
  const series = useMemo(() => buildSeries(scoped, dates), [scoped, dates])

  const managementMetrics = useMemo(() => {
    const rows = scoped.management.filter((row) => {
      const date = dateOf(row)
      return date >= range.from && date <= range.to
    })
    const newest = (items: Row[]) => items.sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0] ?? null
    const latestWeight = newest(rows.filter((row) => row.average_weight_grams != null))
    const latestWaterStatus = newest(rows.filter((row) => Boolean(row.water_quality_status)))
    return {
      recordCount: rows.length,
      waterLiters: sumBy(rows, 'water_consumption_liters'),
      hasWater: rows.some((row) => row.water_consumption_liters != null),
      mortality: sumBy(rows, 'mortality_count'),
      latestWeight,
      latestWaterStatus: latestWaterStatus ? String(latestWaterStatus.water_quality_status) : null,
    }
  }, [scoped.management, range.from, range.to])
  const rangeDays = series.ovos.length
  const rangeText = `${rangeDays} ${rangeDays === 1 ? 'dia' : 'dias'} · ${shortDate(effectiveFrom)} a ${shortDate(range.to)}`

  // A barra de período também comanda o painel de custos (máx. 366 dias, que é o limite da API de valorização).
  useEffect(() => {
    const to = range.to
    const min = addDaysIso(to, -365)
    const from = (range.preset === 'ALL' ? earliest || to : range.from) < min ? min : range.preset === 'ALL' ? earliest || to : range.from
    const preset = range.preset === '1M' ? '30' : range.preset === '3M' ? '90' : 'custom'
    setFilters((current) => (current.from === from && current.to === to && current.preset === preset ? current : { ...current, preset, from, to }))
  }, [range, earliest])

  const costSeries = useMemo(() => {
    const byDay = new Map<string, number>()
    for (const row of scoped.costs) { const d = dateOf(row); if (d && d >= effectiveFrom && d <= range.to) byDay.set(d, (byDay.get(d) || 0) + numeric(row.amount)) }
    return series.ovos.map(({ date }) => ({ date, value: byDay.get(date) || null }))
  }, [scoped.costs, series.ovos, effectiveFrom, range.to])

  // Última leitura de ração do período (a série só tem valor nos dias com registo).
  const feedStats = useMemo(() => {
    const filled = series['ração'].filter((point): point is { date: string; value: number } => typeof point.value === 'number')
    const last = filled[filled.length - 1] ?? null
    return { last, total: filled.reduce((sum, point) => sum + point.value, 0) }
  }, [series])

  // Custos do período por categoria, só com categorias que têm valor.
  const costBreakdown = useMemo(() => {
    const totals = new Map<string, number>()
    for (const row of scoped.costs) {
      const date = dateOf(row)
      if (date < range.from || date > range.to) continue
      const key = String(row.cost_type || 'other')
      totals.set(key, (totals.get(key) || 0) + numeric(row.amount))
    }
    const items = [...totals.entries()].map(([key, value]) => ({ key, name: COST_LABELS[key] ?? 'Outros', value })).filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
    return { items, total: items.reduce((sum, item) => sum + item.value, 0) }
  }, [scoped.costs, range.from, range.to])

  // Mortalidade acumulada (já calculada pela API a partir das baixas) por lote activo: mostra o melhor e o pior.
  const batchRanking = useMemo(() => {
    const rows = scoped.batches
      .filter((row) => row.status === 'active' && numeric(row.birds_count) > 0)
      .map((row) => ({ id: String(row.id), name: String(row.batch_code || 'Lote'), rate: numeric(row.mortality_rate), alive: numeric(row.alive_count) }))
      .sort((a, b) => b.rate - a.rate)
    return rows.slice(0, 8)
  }, [scoped.batches])

  const alerts = useMemo(() => [...data.alerts].sort((a, b) => (alertRank[String(a.alert_type)] ?? 3) - (alertRank[String(b.alert_type)] ?? 3)), [data.alerts])
  const criticalCount = alerts.filter((row) => row.alert_type === 'critical').length
  const warningCount = alerts.filter((row) => row.alert_type === 'warning').length

  const dayLabel = metrics.isToday ? 'hoje' : `em ${shortDate(metrics.refDate)}`
  const compareLabel = metrics.isToday ? 'vs ontem' : 'vs dia anterior'
  const lastRecordNote = !metrics.isToday && metrics.hasProduction ? `Último registo: ${shortDate(metrics.refDate)}` : null

  const keyFigure = service === 'broilers'
    ? { label: 'Aves alojadas', value: loading ? '—' : number(metrics.activeBirds), delta: null as number | null, good: true }
    : { label: `Ovos ${dayLabel}`, value: loading || !metrics.hasProduction ? '—' : number(metrics.eggs), delta: metrics.prevEggs ? ((metrics.eggs - metrics.prevEggs) / metrics.prevEggs) * 100 : null, good: true }
  const loadingTile = loading
  const maxClassMetric = Math.max(0, ...classificationStats.classes.map((item) => classificationStats.hasPrices ? item.value : item.quantity))


  // ───────── Período anterior (só se carrega quando a comparação está activa; reutiliza /api/dashboard/summary) ─────────
  const canCompare = range.preset !== 'ALL' && dates.length > 0 && dates.length <= 366
  const comparing = compare && canCompare
  const prevDates = useMemo(() => { const to = addDaysIso(effectiveFrom, -1); return datesBetween(addDaysIso(to, -(Math.max(dates.length, 1) - 1)), to) }, [effectiveFrom, dates.length])
  useEffect(() => {
    if (!comparing) return
    let cancelled = false
    setPrevLoading(true)
    getClientJson<Partial<Summary>>(`/api/dashboard/summary?from=${prevDates[0]}&to=${prevDates[prevDates.length - 1]}`)
      .then((summary) => { if (!cancelled) setPrevData(normalizeSummary(summary)) })
      .catch((error) => { if (!cancelled) { setPrevData(null); console.error('Falha ao carregar o período anterior:', error) } })
      .finally(() => { if (!cancelled) setPrevLoading(false) })
    return () => { cancelled = true }
  }, [comparing, prevDates])
  const prevScoped = useMemo(() => (comparing && prevData ? scopeSummary(prevData, service) : null), [comparing, prevData, service])
  const prevSeries = useMemo(() => (prevScoped ? buildSeries(prevScoped, prevDates) : null), [prevScoped, prevDates])
  const prevCostSeries = useMemo<SeriesPoint[] | null>(() => {
    if (!prevScoped) return null
    const byDay = new Map<string, number>()
    for (const row of prevScoped.costs) { const d = dateOf(row); if (d) byDay.set(d, (byDay.get(d) || 0) + numeric(row.amount)) }
    return prevDates.map((date) => ({ date, value: byDay.get(date) || null }))
  }, [prevScoped, prevDates])
  const prevFeedTotal = prevSeries ? sumPoints(prevSeries['ração']) : null

  // ───────── Distribuição da produção: ovos do dia de referência por lote ─────────
  const eggsByBatch = useMemo(() => {
    const codeOf = new Map(data.batches.map((batch) => [String(batch.id), String(batch.batch_code || 'Lote')]))
    const totals = new Map<string, number>()
    for (const row of [...scoped.production, ...scoped.lastDay]) {
      if (dateOf(row) !== metrics.refDate) continue
      const key = String(row.batch_id ?? '')
      totals.set(key, (totals.get(key) || 0) + numeric(row.eggs_produced))
    }
    const all = [...totals.entries()].map(([key, value]) => ({ key, name: codeOf.get(key) ?? 'Sem lote', value })).filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
    const top = all.slice(0, 5)
    const rest = all.slice(5).reduce((sum, item) => sum + item.value, 0)
    const items = rest > 0 ? [...top, { key: 'others', name: 'Outros lotes', value: rest }] : top
    return { items, total: all.reduce((sum, item) => sum + item.value, 0) }
  }, [scoped.production, scoped.lastDay, data.batches, metrics.refDate])

  // ───────── Desempenho financeiro: ganhos em valorização vs custos (valores reais da API de valorização) ─────────
  const fin = useMemo(() => (valuation ? buildValuation(valuation, service) : null), [valuation, service])
  const finBuckets = useMemo(() => {
    if (!valuation || !fin) return []
    const n = valuation.dates.length
    const monthly = n > 120
    const size = monthly ? 0 : n <= 14 ? 1 : 7
    const groups: { label: string; Ganhos: number; Custos: number }[] = []
    const key = (i: number) => (monthly ? valuation.dates[i].slice(0, 7) : String(size === 1 ? i : Math.floor(i / size)))
    let last = ''
    for (let i = 0; i < n; i++) {
      const k = key(i)
      if (k !== last) {
        const label = monthly ? new Date(`${valuation.dates[i]}T12:00:00`).toLocaleDateString('pt-MZ', { month: 'short' }) : shortDate(valuation.dates[i])
        groups.push({ label, Ganhos: 0, Custos: 0 }); last = k
      }
      const group = groups[groups.length - 1]
      group.Ganhos += fin.daily.gains[i] || 0
      group.Custos += fin.daily.costs[i] || 0
    }
    return groups.map((group) => ({ ...group, Ganhos: Math.round(group.Ganhos * 100) / 100, Custos: Math.round(group.Custos * 100) / 100 }))
  }, [valuation, fin])
  const finResult = fin ? fin.gains.total - fin.costsTotal : 0
  const hasFinance = finBuckets.some((group) => group.Ganhos > 0 || group.Custos > 0)

  const activeBatchCount = scoped.batches.filter((row) => row.status === 'active').length
  const totalBatchCount = scoped.batches.length
  const money = (value: number) => `MZN ${number(value)}`
  const compactMoney = (value: number) => (Math.abs(value) >= 1000 ? `${number(value / 1000, 1)}k` : String(value))
  const distView = service === 'broilers' ? 'costs' : distTab
  const eggsLabel = metrics.isToday ? 'Ovos/dia' : `Ovos ${shortDate(metrics.refDate)}`

  return <div className="hula-dashboard-shell fixed inset-0 flex bg-[#F7F8F5] font-dashboard text-foreground">
    <div className="hidden h-full lg:block"><Sidebar /></div>
    {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><button aria-label="Fechar navegação" className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} /><div className="relative h-full"><button onClick={() => setMobileOpen(false)} aria-label="Fechar menu" className="absolute right-2 top-2 z-10 rounded bg-[#34472F] p-2 text-white"><X className="h-4 w-4" /></button><Sidebar /></div></div>}
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="hula-dashboard-header shrink-0 border-b border-[#E5E8E2] bg-white">
        <div className="flex items-center gap-3 px-3 py-3 sm:px-5 lg:px-6">
          <button className="rounded-lg p-2 text-[#292F29] hover:bg-brand-tint lg:hidden" aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu className="h-6 w-6" /></button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#292F29]">Dashboard</h1>
            <p className="truncate text-sm text-[#737B72]">Visão geral da sua exploração avícola{service !== 'all' && <span> · {SERVICE_LABELS[service]}</span>}</p>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" aria-label="Período e filtros" className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-3 text-sm font-medium text-[#292F29] shadow-[0_1px_2px_rgba(31,59,43,0.04)] transition hover:border-[#C9D3C2] hover:bg-[#F1F5EE] sm:px-4">
                  <CalendarDays className={`h-4 w-4 text-[#536B3F] ${refetching ? 'animate-pulse' : ''}`} aria-hidden="true" />
                  <span className="hidden sm:inline">{range.preset === 'custom' ? `${shortDate(range.from)} – ${shortDate(range.to)}` : PERIOD_LABELS[range.preset]}</span>
                  <ChevronDown className="h-4 w-4 text-[#737B72]" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(32rem,calc(100vw-1.5rem))] space-y-4 p-5">
                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#737B72]">Período</p>
                  <RangeBar range={range} onChange={setRange} earliest={earliest} busy={refetching} />
                </div>
                <button type="button" onClick={() => setReloadKey((key) => key + 1)} disabled={refetching} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E8E2] bg-white px-3 text-[13px] font-medium text-[#292F29] transition hover:bg-brand-tint disabled:opacity-60"><RefreshCw className={`h-3.5 w-3.5 ${refetching ? 'animate-spin' : ''}`} />Atualizar dados</button>
              </PopoverContent>
            </Popover>
            {identity.farm && <span className="hidden h-11 items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-4 text-sm font-medium text-[#292F29] shadow-[0_1px_2px_rgba(31,59,43,0.04)] md:inline-flex" title="Exploração"><Building2 className="h-4 w-4 text-[#536B3F]" aria-hidden="true" /><span className="max-w-[11rem] truncate">{identity.farm}</span></span>}
            <Link href="/modules/alerts" className="relative rounded-xl p-2.5 text-[#292F29] transition-colors hover:bg-[#EDF2E8]" aria-label={alerts.length > 0 ? `Notificações: ${alerts.length} alertas activos` : 'Notificações'}><Bell className="h-[22px] w-[22px]" />{alerts.length > 0 && <span className={`absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none text-white ${criticalCount > 0 ? 'bg-critical' : 'bg-warning'}`}>{alerts.length > 9 ? '9+' : alerts.length}</span>}</Link>
            {identity.name
              ? <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition-colors hover:bg-[#EDF2E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30" aria-label={`Menu de ${identity.name}`}>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#34472F] text-sm font-semibold text-white" aria-hidden="true">{initialsOf(identity.name)}</span>
                    <span className="hidden max-w-[9rem] truncate text-[13px] font-medium text-[#292F29] sm:block">{identity.name}</span>
                    <ChevronDown className="hidden h-4 w-4 text-[#737B72] sm:block" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="truncate">{identity.name}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link href="/modules/configuration"><Settings className="mr-2 h-4 w-4" />Configurações</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/modules/alerts"><Bell className="mr-2 h-4 w-4" />Alertas</Link></DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              : <Link href="/modules/configuration" className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-brand-tint hover:text-foreground" aria-label="Configurações"><Settings className="h-[20px] w-[20px]" /></Link>}
          </div>
        </div>
      </header>
      <main ref={mainRef} className="hula-dashboard-main flex flex-1 flex-col overflow-y-auto bg-[#F7F8F5] px-3 pb-6 sm:px-5 lg:px-6 lg:pb-6" style={{ ['--dash-bar-h' as string]: '0px' }}>
        <div className="hula-dashboard-content mx-auto flex min-h-full w-full max-w-[1540px] flex-col">

        <div className="space-y-4 pt-4">

        {/* Navegação por áreas para evitar sobrecarga visual */}
        <nav aria-label="Áreas do painel" className="flex flex-wrap items-center gap-1 border-b border-border">
          {([
            { id: 'overview', label: 'Visão geral', icon: Activity },
            { id: 'operations', label: 'Manejo e classificação', icon: ClipboardList },
            { id: 'finance', label: 'Custos e postura', icon: Wallet },
            { id: 'fleet', label: 'Frota', icon: Truck },
          ] as const).map((tab) => {
            const Icon = tab.icon
            const active = dashTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDashTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            )
          })}
          <div className="ml-auto flex max-w-full items-center gap-3 pb-2"><span className="hidden text-xs font-medium text-[#737B72] sm:block">Tipo de produção</span><Segmented size="md" label="Tipo de produção" value={service} onChange={setService} options={serviceOptions.map((key) => ({ key, label: SERVICE_SHORT[key] }))} /></div>
          <span className="hidden w-full pb-2 text-xs capitalize text-muted-foreground 2xl:block 2xl:w-auto">{new Intl.DateTimeFormat('pt-MZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span>
        </nav>

        {!loading && criticalCount > 0 && <section aria-label="Alertas críticos" className={`${'rounded-lg border bg-card'} ${criticalCount > 0 ? 'border-critical/40' : 'border-warning/40'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <p className="flex items-center gap-2 text-sm font-medium text-foreground"><Bell className={`h-4 w-4 ${criticalCount > 0 ? 'text-critical' : 'text-warning'}`} />{alerts.length} {alerts.length === 1 ? 'alerta activo' : 'alertas activos'}
              <span className="font-normal text-muted-foreground">{criticalCount > 0 && `${criticalCount} crítico${criticalCount > 1 ? 's' : ''}`}{criticalCount > 0 && warningCount > 0 && ' · '}{warningCount > 0 && `${warningCount} aviso${warningCount > 1 ? 's' : ''}`}</span>
            </p>
            <div className="flex items-center gap-3 text-xs font-medium">
              {alerts.length > 1 && <button type="button" onClick={() => setAlertsExpanded((prev) => !prev)} aria-expanded={alertsExpanded} className="text-muted-foreground hover:text-foreground">{alertsExpanded ? 'Mostrar menos' : `Mostrar ${Math.min(alerts.length, 4)}`}</button>}
              <Link href="/modules/alerts" className="text-brand-ink hover:underline">Ver todos</Link>
            </div>
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {(alertsExpanded ? alerts.slice(0, 4) : alerts.slice(0, 1)).map((alert, index) => {
              const style = alertStyle[String(alert.alert_type)] ?? alertStyle.info
              return <li key={String(alert.id ?? index)} className="flex items-start gap-3 px-4 py-2.5">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${style.dot}`} title={style.label} aria-label={style.label} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{String(alert.alert_title || 'Alerta')}</p>
                  {Boolean(alert.alert_message) && <p className="line-clamp-1 text-xs text-muted-foreground">{String(alert.alert_message)}</p>}
                </div>
              </li>
            })}
          </ul>
        </section>}

        {dashTab === 'overview' && <>
        {/* 2. Indicadores KPI */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <HeroKpi label="Total de aves" icon={<Bird />} tint="#EAF0E7" ink="#34472F" color="#536B3F" value={loading ? '—' : number(metrics.activeBirds)} loading={loading}>
            {`${number(activeBatchCount)} ${activeBatchCount === 1 ? 'lote activo' : 'lotes activos'}`}
          </HeroKpi>

          {service === 'broilers'
            ? <HeroKpi label="Biomassa viva" icon={<Scale />} tint="#FBF1DC" ink="#B97F1E" color={CHART_COLORS.production} unit="kg" loading={loading || valuationLoading}
                value={valuationLoading || !valuation ? '—' : valuation.broilers.weight.biomass_kg > 0 ? number(valuation.broilers.weight.biomass_kg, 1) : '—'}>
                <span className="block">Peso médio: {valuation?.broilers.weight.avg_g ? `${number(valuation.broilers.weight.avg_g)} g` : '—'}</span>
                <span className="block">{valuation && valuation.broilers.weight.batches_without_weight > 0 ? `${valuation.broilers.weight.batches_without_weight} lote(s) sem pesagem` : 'Aves vivas × último peso médio'}</span>
              </HeroKpi>
            : <HeroKpi label={`Produção de ovos ${dayLabel}`} icon={<Egg />} tint="#FBF1DC" ink="#D69A36" color={CHART_COLORS.production} unit="ovos" loading={loading} trend={series.ovos.map((p) => p.value)}
                value={loading ? '—' : metrics.hasProduction ? number(metrics.eggs) : '—'}>
                {metrics.hasProduction
                  ? <><span className="block"><Delta current={metrics.eggs} previous={metrics.prevEggs} upIsGood label={compareLabel} /></span><span className="block">{metrics.activeBirds > 0 ? `Taxa de postura ${number(metrics.rate, 1)}%` : 'Ovos ÷ aves em lotes activos'}</span></>
                  : 'Ainda sem registos de postura'}
              </HeroKpi>}

          <HeroKpi label={`Mortalidade ${dayLabel}`} icon={<HeartPulse />} tint="#FBECEA" ink="#C65353" color={CHART_COLORS.mortality} unit="aves" loading={loading} trend={series.mortes.map((p) => p.value)} value={loading ? '—' : number(metrics.mortality)}>
            <span className="block"><Delta current={metrics.mortality} previous={metrics.prevMortality} upIsGood={false} label={compareLabel} /></span>
            <span className="block">7 dias: {number(metrics.weekMortality)} ({number(metrics.weekMortalityRate, 2)}%)</span>
          </HeroKpi>

          <HeroKpi label="Consumo de ração" icon={<Wheat />} tint="#F4EEDD" ink="#A88952" color={CHART_COLORS.consumption} unit="kg" loading={loading} trend={series['ração'].map((p) => p.value)} value={loading ? '—' : feedStats.last ? number(feedStats.last.value, 1) : '—'}>
            {feedStats.last ? `Registo de ${shortDate(feedStats.last.date)} · ${number(feedStats.total, 1)} kg no período` : 'Sem consumo registado'}
          </HeroKpi>
        </div>

        {/* 3. Evolução · 4. Desempenho financeiro · 5. Sensores */}
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
          <Panel title="Evolução da produção" icon={<BarChart3 />} className={`lg:col-span-2 xl:col-span-5 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <MetricChart subtitle={rangeText} compare={comparing} onCompareChange={canCompare ? setCompare : undefined} compareBusy={comparing && prevLoading} tabs={[
              ...(service === 'broilers' ? [] : [{ key: 'ovos', label: 'Produção de ovos', data: series.ovos, previous: prevSeries?.ovos, unit: ' ovos', floor: true, color: CHART_COLORS.production, empty: 'Ainda não há dados de postura neste período.' }]),
              { key: 'mortes', label: 'Mortalidade', data: series.mortes, previous: prevSeries?.mortes, unit: ' aves', color: CHART_COLORS.mortality, empty: 'Sem mortalidade registada neste período.' },
              { key: 'racao', label: 'Ração', data: series['ração'], previous: prevSeries?.['ração'], unit: ' kg', decimals: 1, floor: true, color: CHART_COLORS.consumption, empty: 'Ainda não há dados de consumo neste período.' },
              { key: 'custos', label: 'Custos', data: costSeries, previous: prevCostSeries ?? undefined, unit: ' MZN', color: CHART_COLORS.expenses, empty: 'Sem custos registados neste período.' },
            ]} />
          </Panel>

          <Panel title="Desempenho financeiro" icon={<TrendingUp />} className="xl:col-span-4" action={<button type="button" onClick={() => setDashTab('finance')} className="text-xs font-medium text-brand-ink hover:underline">Detalhe</button>}>
            {valuationLoading && !valuation ? <EmptyNote>A carregar valorização…</EmptyNote>
              : valuationError && !valuation ? <EmptyNote>{valuationError}</EmptyNote>
              : !fin ? <EmptyNote>Sem dados de valorização.</EmptyNote>
              : <div className="flex min-h-0 flex-1 flex-col">
                <p className="text-xs text-[#737B72]">Resultado estimado · {rangeText}</p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className={`text-[28px] font-bold leading-tight tracking-tight tabular-nums ${finResult < 0 ? 'text-critical' : 'text-[#292F29]'}`}>{money(finResult)}</p>
                  {fin.previous && fin.previous.result > 0 && <span className="text-xs"><Delta current={finResult} previous={fin.previous.result} upIsGood label="vs período anterior" /></span>}
                </div>
                <p className="mt-0.5 text-xs text-[#737B72]">Ganhos {money(fin.gains.total)} − custos {money(fin.costsTotal)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#292F29]">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#34472F]" aria-hidden="true" />Ganhos em valorização</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#D69A36]" aria-hidden="true" />Custos</span>
                </div>
                <div className="relative mt-2 min-h-[180px] flex-1">
                  <div className="absolute inset-0">
                    {!hasFinance ? <EmptyNote height={180}>Sem ganhos nem custos neste período.</EmptyNote>
                      : <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={finBuckets} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={3}>
                          <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: CHART_COLORS.grid }} minTickGap={16} />
                          <YAxis width={44} tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} tickFormatter={compactMoney} />
                          <ChartTooltip cursor={{ fill: 'rgba(52,71,47,0.05)' }} contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [money(Number(value)), String(name)]} />
                          <Bar dataKey="Ganhos" fill="#34472F" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                          <Bar dataKey="Custos" fill="#D69A36" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                        </BarChart>
                      </ResponsiveContainer>}
                  </div>
                </div>
                {(fin.missingGains.length > 0) && <p className="mt-2 text-xs text-amber-700">Ganhos parciais: faltam preços por definir em <button type="button" onClick={() => setDashTab('finance')} className="font-medium underline">Custos e postura</button>.</p>}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#EEF1EB] pt-2.5 text-xs text-[#737B72]">
                  <span>Custos de hoje: <span className="font-medium text-[#292F29]">{loading ? '—' : money(metrics.todayCosts)}</span></span>
                  <span>7 dias: <span className="font-medium text-[#292F29]">{loading ? '—' : money(metrics.weekCosts)}</span></span>
                </div>
              </div>}
          </Panel>

          <div className="xl:col-span-3 [&>article]:h-full"><AmbienceLivePanel /></div>

          {/* 6. Distribuição · 7. Ração · 8. Lotes activos · 9. Alertas (por baixo dos sensores) */}
          <Panel title="Distribuição da produção" icon={<PieIcon />} className={`xl:col-span-3 ${refetching ? 'opacity-70 transition-opacity' : ''}`} action={service === 'broilers' ? undefined : <Segmented label="Distribuição" value={distView} onChange={setDistTab} options={[{ key: 'production', label: 'Ovos' }, { key: 'costs', label: 'Custos' }]} />}>
            {loading ? <EmptyNote>A carregar…</EmptyNote>
              : distView === 'production'
                ? eggsByBatch.items.length === 0 ? <EmptyNote>Sem produção de ovos registada.</EmptyNote>
                  : <DonutBreakdown items={eggsByBatch.items} total={eggsByBatch.total} centerValue={number(eggsByBatch.total)} centerLabel={eggsLabel} format={(v) => number(v)} ariaLabel={`Ovos por lote, total ${number(eggsByBatch.total)}`} />
                : costBreakdown.items.length === 0 ? <EmptyNote>Sem custos registados neste período.</EmptyNote>
                  : <DonutBreakdown items={costBreakdown.items} total={costBreakdown.total} centerValue={number(costBreakdown.total)} centerLabel="MZN" format={(v) => number(v)} ariaLabel={`Custos por categoria, total ${number(costBreakdown.total, 2)} MZN`} />}
          </Panel>

          <Panel title="Consumo de ração" icon={<Wheat />} className={`xl:col-span-3 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            {loading ? <EmptyNote>A carregar…</EmptyNote> : !feedStats.last ? <EmptyNote>Ainda não há dados de consumo neste período.</EmptyNote> : <div className="flex min-h-0 flex-1 flex-col">
              <p className="text-xs text-[#737B72]">Total do período · {rangeText}</p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-[28px] font-bold leading-tight tracking-tight tabular-nums text-[#292F29]">{feedText(feedStats.total).value}<span className="ml-1 text-sm font-normal text-[#737B72]">{feedText(feedStats.total).unit}</span></p>
                {comparing && prevFeedTotal !== null && prevFeedTotal > 0 && (() => { const change = ((feedStats.total - prevFeedTotal) / prevFeedTotal) * 100; return <span className="text-xs text-[#737B72]">{change >= 0 ? '▲' : '▼'} {Math.abs(change).toLocaleString('pt-MZ', { maximumFractionDigits: 1 })}% vs período anterior</span> })()}
              </div>
              <p className="mt-0.5 text-xs text-[#737B72]">Último registo: {number(feedStats.last.value, 1)} kg em {shortDate(feedStats.last.date)}</p>
              <div className="relative mt-3 min-h-[130px] flex-1">
                <div className="absolute inset-0"><ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series['ração'].map((p) => ({ ...p, label: shortDate(p.date) }))} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                    <defs><linearGradient id="feed-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#536B3F" stopOpacity={0.3} /><stop offset="100%" stopColor="#536B3F" stopOpacity={0.02} /></linearGradient></defs>
                    <XAxis dataKey="label" hide />
                    <YAxis hide domain={['dataMin', 'dataMax']} />
                    <ChartTooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${number(Number(value), 1)} kg`, 'Ração']} />
                    <Area type="monotone" dataKey="value" baseValue="dataMin" stroke="#536B3F" strokeWidth={2} fill="url(#feed-fill)" connectNulls dot={false} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer></div>
              </div>
            </div>}
          </Panel>

          <Panel title="Lotes activos" icon={<Layers />} className={`xl:col-span-3 ${refetching ? 'opacity-70 transition-opacity' : ''}`} action={<Link href="/modules/batches" className="text-xs font-medium text-brand-ink hover:underline">Ver lotes</Link>}>
            {loading ? <EmptyNote>A carregar lotes…</EmptyNote> : <div className="flex min-h-0 flex-1 flex-col">
              <p className="flex items-baseline gap-2"><span className="text-[28px] font-bold leading-none tabular-nums text-[#292F29]">{number(activeBatchCount)}</span><span className="text-sm text-[#737B72]">de {number(totalBatchCount)} {totalBatchCount === 1 ? 'lote' : 'lotes'}</span></p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF2E8]" role="img" aria-label={`${activeBatchCount} de ${totalBatchCount} lotes activos`}><div className="h-full rounded-full bg-[#536B3F]" style={{ width: `${totalBatchCount > 0 ? (activeBatchCount / totalBatchCount) * 100 : 0}%` }} /></div>
              {batchRanking.length === 0 ? <p className="mt-4 text-sm text-[#737B72]">Sem lotes activos para comparar.</p>
                : <ul className="mt-4 flex-1 space-y-3">
                  <li className="text-[11px] font-medium uppercase tracking-wide text-[#737B72]">Mortalidade acumulada</li>
                  {batchRanking.slice(0, 4).map((item) => {
                    const max = Math.max(...batchRanking.map((row) => row.rate), 0.01)
                    return <li key={item.id}>
                      <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="truncate font-medium text-[#292F29]">{item.name}</span><span className="tabular-nums text-[#292F29]">{number(item.rate, 2)}%</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#F1F3EF]" role="img" aria-label={`${item.name}: ${number(item.rate, 2)}%`}><div className="h-full rounded-full" style={{ width: `${Math.max(2, (item.rate / max) * 100)}%`, background: CHART_COLORS.mortality }} /></div>
                      <p className="mt-0.5 text-xs text-[#737B72]">{number(item.alive)} aves vivas</p>
                    </li>
                  })}
                </ul>}
              <Link href="/modules/batches" className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#E5E8E2] bg-white text-sm font-medium text-[#292F29] transition-colors hover:border-[#C9D3C2] hover:bg-[#F1F5EE]">Ver lotes<ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>}
          </Panel>

          <Panel title="Alertas recentes" icon={<Bell />} className="xl:col-span-3" action={<Link href="/modules/alerts" className="inline-flex items-center gap-1 text-xs font-medium text-[#292F29] hover:underline">Ver todos<ArrowRight className="h-3 w-3" /></Link>}>
            {loading ? <EmptyNote>A carregar alertas…</EmptyNote>
              : alerts.length === 0 ? <EmptyNote>Tudo em ordem: nenhum alerta activo neste momento.</EmptyNote>
              : <ul className="divide-y divide-[#EEF1EB]">
                {alerts.slice(0, 5).map((alert, index) => {
                  const style = alertStyle[String(alert.alert_type)] ?? alertStyle.info
                  const Icon = style.icon
                  const ago = timeAgo(alert.created_at as string | undefined)
                  return <li key={String(alert.id ?? index)} className="flex items-start gap-3 rounded-md py-3 transition-colors hover:bg-[#F7F8F5] first:pt-1.5 last:pb-1.5">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${style.tint}`}><Icon className={`h-4 w-4 ${style.tone}`} aria-label={style.label} /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium text-[#292F29]" title={String(alert.alert_title || 'Alerta')}>{String(alert.alert_title || 'Alerta')}</p>{Boolean(alert.alert_message) && <p className="line-clamp-1 text-xs text-[#737B72]">{String(alert.alert_message)}</p>}</div>
                    {ago && <span className="shrink-0 text-xs text-[#737B72]">{ago}</span>}
                  </li>
                })}
              </ul>}
          </Panel>
        </div>

        {/* 10. Acções rápidas */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <section aria-label="Acções rápidas" className="min-w-0">
            <h2 className="mb-2 text-base font-semibold text-[#292F29]">Ações rápidas</h2>
            <div className="flex flex-wrap items-center gap-2">
              {quickActions.map((item, index) => { const Icon = item.icon; return <Link key={item.href} href={item.href} className={`inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-sm font-medium shadow-[0_1px_2px_rgba(31,59,43,0.04)] transition-all hover:-translate-y-px hover:shadow-[0_4px_12px_rgba(31,59,43,0.10)] ${index === 0 ? 'border-[#34472F] bg-[#34472F] text-white hover:bg-[#2B3B27]' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:border-[#C9D3C2] hover:bg-[#F1F5EE]'}`}>{index === 0 ? <Plus className="h-4 w-4" /> : <Icon className="h-4 w-4 text-[#536B3F]" />}{item.name}</Link> })}
            </div>
          </section>
          <div className="flex items-center gap-3 rounded-xl border border-[#E5E8E2] bg-gradient-to-r from-[#EDF2E8] to-[#DDE7D3] px-5 py-3 lg:w-[22rem]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#34472F]" aria-hidden="true"><Sprout className="h-5 w-5" /></span>
            <div className="min-w-0"><p className="text-[15px] font-semibold text-[#34472F]">Hula Agro</p><p className="text-xs text-[#536B3F]">Tecnologia ao serviço da sua produção</p></div>
          </div>
        </div>
        </>}

        {dashTab === 'operations' && <>
        <Section id="manejo" title="Manejo diário" icon={<ClipboardList className="h-4 w-4" />} right={<><span>{rangeText}</span><Link href="/modules/daily-management" className="font-semibold text-brand-ink hover:underline">Abrir manejo →</Link></>}>
          <div className={`space-y-3 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <KpiTile label="Registos de manejo" value={loading ? '—' : number(managementMetrics.recordCount)} icon={<ClipboardList />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">Observações e medições no período</p>
              </KpiTile>
              <KpiTile label="Água registada no manejo" value={loading || !managementMetrics.hasWater ? '—' : `${number(managementMetrics.waterLiters, 1)} L`} icon={<Droplets />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">{managementMetrics.hasWater ? 'Total de registos de água no período' : 'Sem medições de água no período'}</p>
              </KpiTile>
              <KpiTile label="Último peso observado" value={loading || !managementMetrics.latestWeight ? '—' : `${number(numeric(managementMetrics.latestWeight.average_weight_grams), 0)} g`} icon={<Scale />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">{managementMetrics.latestWeight ? `Manejo · ${shortDate(dateOf(managementMetrics.latestWeight))}${managementMetrics.latestWeight.weight_uniformity != null ? ` · uniformidade ${number(numeric(managementMetrics.latestWeight.weight_uniformity), 1)}%` : ''}` : 'Sem pesagens de manejo no período'}</p>
              </KpiTile>
              <KpiTile label="Mortalidade registada no manejo" value={loading ? '—' : number(managementMetrics.mortality)} icon={<AlertTriangle />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">Detalhe da origem; não é somado outra vez ao KPI global</p>
              </KpiTile>
              <KpiTile label="Qualidade da água (último registo)" value={loading ? '—' : managementMetrics.latestWaterStatus ?? '—'} icon={<Droplets />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">Estado informado durante o manejo</p>
              </KpiTile>
            </div>
            <ChartCard className={DASHBOARD_CARD_CLASS}>
              <TimelineChart title="Consumo de água registado no manejo" subtitle={`Litros por dia · ${rangeText}`} data={series.águaManejo} unit=" L" valueLabel="Água" decimals={1} empty="Ainda não há registos de água neste período." color="#5283A8" />
            </ChartCard>
          </div>
        </Section>

        <Section id="classificacao" title="Análise da classificação" icon={<Scale className="h-4 w-4" />} right={<><span>{rangeText}</span><Link href="/modules/production/classification" className="font-semibold text-brand-ink hover:underline">Ver classificações →</Link></>}>
          <div className={`space-y-4 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <KpiTile label="Registos de classificação" value={loading ? '—' : number(classificationStats.classificationCount)} icon={<Activity />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">No período e exploração selecionados</p>
              </KpiTile>
              <KpiTile label="Unidades classificadas" value={loading ? '—' : number(classificationStats.totalUnits)} icon={<Egg />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#737B72]">Ovos e aves distribuídos por classe</p>
              </KpiTile>
              <KpiTile label="Valor potencial de venda" value={loading ? '—' : classificationStats.hasPrices ? `MZN ${number(classificationStats.totalValue, 2)}` : '—'} icon={<Wallet />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                {classificationStats.hasPrices
                  ? <p className="text-xs text-[#737B72]">Preço médio: MZN {number(classificationStats.totalValue / classificationStats.pricedUnits, 2)} por unidade</p>
                  : <p className="text-xs text-[#737B72]">Registe preços por classe para calcular o valor</p>}
              </KpiTile>
            </div>

            <ChartCard className={DASHBOARD_CARD_CLASS}>
              <div className="mb-4">
                <h3 className="font-bold text-[#292F29]">{classificationStats.hasPrices ? 'Valor estimado por classe' : 'Quantidade por classe'}</h3>
                <p className="mt-1 text-xs text-[#737B72]">Principais classes no período selecionado · até 8 classes</p>
              </div>
              {loading ? <div className="flex h-40 items-center justify-center text-sm text-[#737B72]">A carregar classificações…</div>
                : classificationStats.classes.length === 0 ? <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-lg bg-[#F8F9F6] text-center text-sm text-[#737B72]">
                  <p>{classificationStats.classificationCount > 0 ? 'Há registos sem detalhe das classes neste período.' : 'Não há classificações neste período para estes filtros.'}</p>
                  <Link href="/modules/production/classification" className="font-semibold text-brand-ink hover:underline">{classificationStats.classificationCount > 0 ? 'Consultar registos' : 'Registar classificação'}</Link>
                </div>
                : <div className="space-y-4">
                  {classificationStats.classes.map((item) => {
                    const metric = classificationStats.hasPrices ? item.value : item.quantity
                    const width = maxClassMetric > 0 ? (metric / maxClassMetric) * 100 : 0
                    return <div key={item.key}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#292F29]" title={item.label}>{item.label}</p>
                          <p className="text-xs text-[#737B72]">{number(item.quantity)} unidades classificadas</p>
                        </div>
                        <div className="shrink-0 text-right">
                          {classificationStats.hasPrices
                            ? <><p className="text-sm font-bold tabular-nums text-[#34845A]">MZN {number(item.value, 2)}</p>{item.pricedUnits > 0 && <p className="text-xs text-[#737B72]">MZN {number(item.value / item.pricedUnits, 2)} por unidade</p>}</>
                            : <p className="text-sm font-bold tabular-nums text-[#292F29]">{number(item.quantity)} unidades</p>}
                        </div>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF2E8]" role="img" aria-label={`${item.label}: ${classificationStats.hasPrices ? `MZN ${number(item.value, 2)}` : `${number(item.quantity)} unidades`}`}>
                        <div className="h-full rounded-full bg-[#34472D] transition-[width]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  })}
                  {classificationStats.hasPrices && <p className="border-t border-[#E5E8E2] pt-3 text-xs text-[#737B72]">
                    Valor calculado com os preços guardados nas classificações; não representa vendas confirmadas.
                    {classificationStats.pricedUnits < classificationStats.totalUnits && ` Parcial: ${number(Math.max(0, classificationStats.totalUnits - classificationStats.pricedUnits))} unidades sem preço.`}
                  </p>}
                </div>}
            </ChartCard>
          </div>
        </Section>
        </>}

        {dashTab === 'finance' && <>
        <Section id="custos" title="Custos e valorização" badge="MZN" icon={<Wallet className="h-4 w-4" />} right={<span>Segue o período da barra de topo</span>}>
          <ValuationPanel data={valuation} loading={valuationLoading} error={valuationError} service={service} filters={filters} onFilters={setFilters} onSavePrices={savePrices} followsBar />
        </Section>

        {(service === 'all' || service === 'layers' || service === 'breeders') ? <Section id="postura" title="Análise de postura" badge="MZN" icon={<Egg className="h-4 w-4" />} right={<Link href="/modules/production/laying-rate" className="font-semibold text-brand-ink hover:underline">Ver taxa detalhada</Link>}>
          {selectedBatchType && selectedBatchType !== 'layers' && selectedBatchType !== 'breeders'
            ? <p className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-5 py-6 text-center text-sm text-[#737B72]">O lote escolhido em “Custos e valorização” não é de poedeiras. Escolha “Todos os lotes” ou um lote de postura para ver esta análise.</p>
            : <LayersAnalysisPanel from={filters.from} to={filters.to} batch={filters.batch} onPricesSaved={refreshValuation} />}
        </Section>
        : <p className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-5 py-6 text-center text-sm text-[#737B72]">A análise de postura aplica-se apenas a Poedeiras e Reprodutoras.</p>}
        </>}

        {dashTab === 'fleet' && (
          <Section id="frota" title="Frota e telemetria" icon={<Truck className="h-4 w-4" />} right={<Link href="/modules/wialon" className="font-semibold text-brand-ink hover:underline">Abrir gestão de frota →</Link>}>
            <WialonMapPanel />
          </Section>
        )}
        </div>
        </div>
      </main>
    </div>
  </div>
}
