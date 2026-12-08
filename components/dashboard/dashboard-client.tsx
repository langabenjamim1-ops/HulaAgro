'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Activity, AlertTriangle, Bell, BellOff, Bird, Boxes, ChartNoAxesCombined, ClipboardList, Droplets, Egg, Menu, Percent, Scale, Settings, SlidersHorizontal, Stethoscope, Truck, Wallet, X } from 'lucide-react'
import { TimelineChart } from '@/components/charts/timeline-chart'
import { ChartCard, KpiTile, RangeBar, Section, addDaysIso, rangeFor, type Range } from '@/components/dashboard/dash-ui'
import Sidebar from '@/components/sidebar/sidebar'
import WialonMapPanel from '@/components/wialon/wialon-map-panel'
import LayersAnalysisPanel from '@/components/dashboard/layers-analysis-panel'
import ValuationPanel, { SERVICE_LABELS, defaultFilters, valuationUrl, type Filters, type Prices, type Service, type ValuationData } from '@/components/dashboard/valuation-panel'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import { criterionById, gradesTotal, readCriterionId, readGrades } from '@/lib/classification'

type Row = Record<string, unknown>
type Summary = { batches: Row[]; production: Row[]; management: Row[]; classifications: Row[]; daily: Row[]; costs: Row[]; nutrition: Row[]; alerts: Row[]; lastDay: Row[] }
type ClassStat = { key: string; label: string; quantity: number; value: number; pricedUnits: number }

const emptySummary: Summary = { batches: [], production: [], management: [], classifications: [], daily: [], costs: [], nutrition: [], alerts: [], lastDay: [] }
const KPI_ICON_CLASS = 'bg-[#F1F3EB] text-[#53602E]'
const DASHBOARD_CARD_CLASS = '!rounded-xl !border !border-[#E7EAE5] !shadow-none !p-4'
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const numeric = (value: unknown) => Number(value) || 0
const dateOf = (row: Row) => String(row.record_date || '').slice(0, 10)
const classificationDateOf = (row: Row) => String(row.classification_date || '').slice(0, 10)
const sumBy = (rows: Row[], field: string) => rows.reduce((sum, row) => sum + numeric(row[field]), 0)
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
const number = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const previousDay = (date: string) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - 1); return localDate(d) }
const asArray = (value: unknown): Row[] => (Array.isArray(value) ? value : [])

const quickLinks = [
  { name: 'Gestão de lotes', href: '/modules/batches', icon: Bird },
  { name: 'Produção', href: '/modules/production', icon: Egg },
  { name: 'Saúde animal', href: '/modules/health', icon: Stethoscope },
  { name: 'Manejo diário', href: '/modules/daily-management', icon: ClipboardList },
  { name: 'Compras e stock', href: '/modules/purchases', icon: Boxes },
  { name: 'Custos', href: '/modules/costs', icon: Wallet },
  { name: 'Frota', href: '/modules/wialon', icon: Truck },
  { name: 'Análises', href: '/modules/analysis', icon: ChartNoAxesCombined },
]

const alertRank: Record<string, number> = { critical: 0, warning: 1, info: 2 }
const alertStyle: Record<string, { label: string; chip: string }> = {
  critical: { label: 'Crítico', chip: 'bg-[#FCEBEC] text-[#C0383F]' },
  warning: { label: 'Aviso', chip: 'bg-[#FDF1E3] text-[#B85F0A]' },
  info: { label: 'Informação', chip: 'bg-[#E8F0FB] text-[#3B6FB8]' },
}

/** Variação percentual. `upIsGood` define se subir é bom (verde) ou mau (vermelho). */
function Delta({ current, previous, upIsGood, label }: { current: number; previous: number | null; upIsGood: boolean; label: string }) {
  if (previous === null || previous === 0) return <p className="mt-1 text-xs text-[#9AA4BA]">Sem dia anterior para comparar</p>
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 0.05) return <p className="mt-1 text-xs text-[#6B7488]">= igual {label}</p>
  const good = change > 0 === upIsGood
  return <p className={`mt-1 text-xs font-semibold ${good ? 'text-[#1E9E7E]' : 'text-[#D96970]'}`}>{change > 0 ? '▲' : '▼'} {number(Math.abs(change), 1)}% <span className="font-normal text-[#6B7488]">{label}</span></p>
}

export default function DashboardClient() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [data, setData] = useState<Summary>(emptySummary)
  const [loading, setLoading] = useState(true)
  const [refetching, setRefetching] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [range, setRange] = useState<Range>(() => rangeFor('1M'))
  const barRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const [service, setService] = useState<Service>('all')
  const [filters, setFilters] = useState<Filters>(() => defaultFilters())
  const [valuation, setValuation] = useState<ValuationData | null>(null)
  const [valuationLoading, setValuationLoading] = useState(true)
  const [valuationError, setValuationError] = useState<string | null>(null)

  // Pede à API desde o início do período escolhido (mínimo 7 dias, que os indicadores semanais precisam).
  const weekAgo = localDate(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000))
  const fetchFrom = range.from < weekAgo ? range.from : weekAgo
  useEffect(() => {
    let cancelled = false
    setRefetching(true)
    getClientJson<Partial<Summary>>(`/api/dashboard/summary?from=${fetchFrom}&to=${range.to}`)
      .then((summary) => { if (!cancelled) setData({
        batches: asArray(summary.batches), production: asArray(summary.production), management: asArray(summary.management), classifications: asArray(summary.classifications), daily: asArray(summary.daily),
        costs: asArray(summary.costs), nutrition: asArray(summary.nutrition), alerts: asArray(summary.alerts), lastDay: asArray(summary.lastDay),
      }) })
      .catch((error) => console.error('Falha ao carregar o resumo do painel:', error))
      .finally(() => { if (!cancelled) { setLoading(false); setRefetching(false) } })
    return () => { cancelled = true }
  }, [fetchFrom, range.to])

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
  const scoped = useMemo<Summary>(() => {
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
  }, [data, service])

  const serviceOptions = useMemo(() => {
    const hasBreeders = data.batches.some((row) => row.bird_type === 'breeders')
    return (['all', 'layers', 'broilers', ...(hasBreeders || service === 'breeders' ? ['breeders'] : [])] as Service[])
  }, [data.batches, service])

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
  const series = useMemo(() => {
    const sumMap = (rows: Row[], field: string) => { const map = new Map<string, number>(); for (const row of rows) { const d = dateOf(row); if (d) map.set(d, (map.get(d) || 0) + numeric(row[field])) } return map }
    const eggs = sumMap(scoped.production, 'eggs_produced'), prodDead = sumMap(scoped.production, 'mortality_count'), dailyDead = sumMap(scoped.daily, 'mortality_count')
    const managementWater = sumMap(scoped.management, 'water_consumption_liters')
    const nutrition = sumMap(scoped.nutrition, 'consumption_kg'), prodFeed = sumMap(scoped.production, 'feed_consumption')
    const nutritionDates = new Set(scoped.nutrition.map(dateOf))
    const dates: string[] = []
    for (let d = effectiveFrom, guard = 0; d <= range.to && guard < 1500; d = addDaysIso(d, 1), guard++) dates.push(d)
    const pick = (map: Map<string, number>, d: string) => (map.has(d) ? map.get(d)! : null)
    return {
      ovos: dates.map((date) => ({ date, value: pick(eggs, date) || null })),
      mortes: dates.map((date) => ({ date, value: Math.max(prodDead.get(date) || 0, dailyDead.get(date) || 0) || null })),
      // Nutrição, se houver registos nesse dia; senão a ração registada no formulário do lote (sem somar as duas).
      ração: dates.map((date) => ({ date, value: (nutritionDates.has(date) ? nutrition.get(date) : prodFeed.get(date)) || null })),
      águaManejo: dates.map((date) => ({ date, value: managementWater.get(date) || null })),
    }
  }, [scoped, effectiveFrom, range.to])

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

  return <div className="fixed inset-0 flex bg-white font-dashboard text-foreground">
    <div className="hidden h-full lg:block"><Sidebar /></div>
    {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><button aria-label="Fechar navegação" className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} /><div className="relative h-full"><button onClick={() => setMobileOpen(false)} aria-label="Fechar menu" className="absolute right-2 top-2 z-10 rounded bg-[#5F5E73] p-2 text-white"><X className="h-4 w-4" /></button><Sidebar /></div></div>}
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7EAE5] bg-white px-3 sm:px-5 lg:px-6"><div className="flex items-center gap-3"><button className="rounded-lg p-2 hover:bg-[#F4F7FE] lg:hidden" aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu className="h-5 w-5" /></button><span className="text-sm font-bold">HULA Agro</span><span className="text-sm text-[#6B7488]">/</span><span className="text-sm text-[#6B7488]">Painel de gestão</span></div><Link href="/modules/configuration" className="rounded-lg p-2 text-[#6B7488] hover:bg-[#F4F7FE]" aria-label="Configurações"><Settings className="h-5 w-5" /></Link></header>
      <main ref={mainRef} className="flex-1 overflow-y-auto px-3 pb-5 sm:px-5 lg:px-6 lg:pb-6" style={{ ['--dash-bar-h' as string]: '3.5rem' }}>
        <div className="mx-auto max-w-[1440px]">

        {/* Barra fixa: número principal + tipo de serviço + período. Fica sempre visível ao rolar. */}
        <div ref={barRef} className="sticky top-0 z-30 -mx-3 border-b border-[#E7EAE5] bg-white/95 px-3 py-2 backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6" aria-label="Filtros do painel">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex min-w-0 items-baseline gap-2.5" aria-live="polite">
              <span className="text-[23px] font-bold leading-none tabular-nums" style={{ color: '#272D3B' }}>{keyFigure.value}</span>
              {keyFigure.delta !== null && Math.abs(keyFigure.delta) >= 0.05 && <span className={`text-xs font-semibold ${keyFigure.delta > 0 ? 'text-[#1E9E7E]' : 'text-[#D96970]'}`}>{keyFigure.delta > 0 ? '▲' : '▼'} {number(Math.abs(keyFigure.delta), 1)}%</span>}
              <span className="truncate text-sm font-semibold text-[#272D3B]">{keyFigure.label}<span className="hidden sm:inline"><span className="mx-1.5 text-[#B9C6C3]">|</span><span className="font-bold text-brand-ink">{SERVICE_LABELS[service]}</span></span></span>
            </div>
            <button type="button" aria-expanded={filtersOpen} aria-controls="dash-filters" onClick={() => setFiltersOpen((open) => !open)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-[#D5DDEE] bg-white px-3 text-xs font-semibold text-[#3A4256] sm:hidden"><SlidersHorizontal className="h-3.5 w-3.5" />Filtros · {range.preset === 'custom' ? 'Datas' : range.preset === 'ALL' ? 'Tudo' : range.preset}</button>
            <div id="dash-filters" className={`${filtersOpen ? 'flex' : 'hidden'} w-full flex-col gap-2 sm:contents`}>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Escolher o tipo de serviço">{serviceOptions.map((option) => <button key={option} type="button" aria-pressed={service === option} onClick={() => setService(option)} className={`inline-flex h-8 items-center rounded-md border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${service === option ? 'border-transparent bg-primary text-white shadow-sm' : 'border-[#D5DDEE] bg-white text-[#3A4256] hover:bg-[#F4F7FE]'}`}>{SERVICE_LABELS[option]}</button>)}</div>
              <RangeBar range={range} onChange={setRange} earliest={earliest} busy={refetching} />
            </div>
            <Link href="/modules/batches/create" className="hidden h-8 items-center justify-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-white transition hover:bg-brand-hover sm:ml-auto sm:inline-flex">+ Novo lote</Link>
          </div>
        </div>

        <div className="space-y-6 pt-5">
        <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-ink">{new Intl.DateTimeFormat('pt-MZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p><h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#272D3B] sm:text-2xl">Resumo da exploração</h1><p className="mt-1.5 text-sm text-[#6B7488]">Indicadores calculados a partir dos registos do sistema · {SERVICE_LABELS[service]}.</p></div><Link href="/modules/batches/create" className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover sm:hidden">+ Novo lote</Link></section>

        {!loading && (alerts.length > 0
          ? <Section id="alertas" title="Alertas ativos" badge={String(alerts.length)} icon={<Bell className={`h-4 w-4 ${criticalCount > 0 ? 'text-[#C0383F]' : 'text-[#B85F0A]'}`} />}
              right={<><span>{criticalCount > 0 && `${criticalCount} crítico${criticalCount > 1 ? 's' : ''}`}{criticalCount > 0 && warningCount > 0 && ' · '}{warningCount > 0 && `${warningCount} aviso${warningCount > 1 ? 's' : ''}`}</span><Link href="/modules/alerts" className="font-semibold text-brand-ink hover:underline">Ver todos</Link></>}>
              <div className={`rounded-xl border p-4 ${criticalCount > 0 ? 'border-[#F3C9CC] bg-[#FFF7F7]' : 'border-[#F2DDBF] bg-[#FFFAF2]'}`}>
                <ul className="space-y-2">{alerts.slice(0, 3).map((alert, index) => { const style = alertStyle[String(alert.alert_type)] ?? alertStyle.info; return <li key={String(alert.id ?? index)} className="flex items-start gap-3 rounded-lg bg-white/80 p-3"><span className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${style.chip}`}>{style.label}</span><div className="min-w-0"><p className="text-sm font-semibold">{String(alert.alert_title || 'Alerta')}</p>{Boolean(alert.alert_message) && <p className="line-clamp-2 text-xs text-[#6B7488]">{String(alert.alert_message)}</p>}</div></li> })}</ul>
                {alerts.length > 3 && <p className="mt-2 text-xs text-[#6B7488]">e mais {alerts.length - 3} por ver.</p>}
              </div>
            </Section>
          : <section className="flex items-center gap-2 rounded-xl border border-[#D5EFE6] bg-[#F3FBF8] px-4 py-3 text-sm text-[#1E7F66]"><BellOff className="h-4 w-4" />Sem alertas ativos neste momento.</section>)}

        <Section id="indicadores" title="Indicadores-chave" icon={<Activity className="h-4 w-4" />} right={<span>{SERVICE_LABELS[service]}</span>}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <KpiTile label="Aves alojadas em lotes ativos" value={loading ? '—' : number(metrics.activeBirds)} icon={<Bird />} iconClass={KPI_ICON_CLASS} loading={loadingTile} className={DASHBOARD_CARD_CLASS}>
              <p className="text-xs text-[#9AA4BA]">Soma das aves vivas nos lotes ativos</p>
            </KpiTile>

            {service === 'broilers' ? <>
              <KpiTile label="Biomassa viva de corte" value={valuationLoading || !valuation ? '—' : valuation.broilers.weight.biomass_kg > 0 ? `${number(valuation.broilers.weight.biomass_kg, 1)} kg` : '—'} icon={<Scale />} iconClass={KPI_ICON_CLASS} loading={loading || valuationLoading} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">Aves vivas × último peso médio</p>
              </KpiTile>
              <KpiTile label="Peso médio atual" value={valuationLoading || !valuation ? '—' : valuation.broilers.weight.avg_g ? `${number(valuation.broilers.weight.avg_g)} g` : '—'} icon={<Percent />} iconClass={KPI_ICON_CLASS} loading={loading || valuationLoading} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">{valuation && valuation.broilers.weight.batches_without_weight > 0 ? `${valuation.broilers.weight.batches_without_weight} lote(s) sem pesagem` : 'Média ponderada pelas aves vivas'}</p>
              </KpiTile>
            </> : <>
              <KpiTile label={`Ovos registados ${dayLabel}`} value={loading ? '—' : metrics.hasProduction ? number(metrics.eggs) : '—'} icon={<Egg />} iconClass={KPI_ICON_CLASS} loading={loadingTile} className={DASHBOARD_CARD_CLASS}>
                {metrics.hasProduction ? <Delta current={metrics.eggs} previous={metrics.prevEggs} upIsGood label={compareLabel} /> : <p className="text-xs text-[#9AA4BA]">Ainda sem registos de postura</p>}
                {lastRecordNote && <p className="mt-1 text-xs text-[#B85F0A]">{lastRecordNote}</p>}
              </KpiTile>
              <KpiTile label={`Taxa de postura ${dayLabel}`} value={loading ? '—' : metrics.hasProduction && metrics.activeBirds > 0 ? `${number(metrics.rate, 1)}%` : '—'} icon={<Percent />} iconClass={KPI_ICON_CLASS} loading={loadingTile} className={DASHBOARD_CARD_CLASS}>
                {metrics.hasProduction && metrics.activeBirds > 0 && <Delta current={metrics.rate} previous={metrics.prevRate} upIsGood label={compareLabel} />}
                <p className="mt-1 text-xs text-[#9AA4BA]">Ovos ÷ aves em lotes ativos</p>
              </KpiTile>
            </>}

            <KpiTile label={`Mortalidade ${dayLabel}`} value={loading ? '—' : number(metrics.mortality)} icon={<AlertTriangle />} iconClass={KPI_ICON_CLASS} loading={loadingTile} className={DASHBOARD_CARD_CLASS}>
              <Delta current={metrics.mortality} previous={metrics.prevMortality} upIsGood={false} label={compareLabel} />
              <p className="mt-1 text-xs text-[#9AA4BA]">7 dias: {number(metrics.weekMortality)} aves ({number(metrics.weekMortalityRate, 2)}%)</p>
            </KpiTile>

            <KpiTile label="Custos registados hoje" value={loading ? '—' : `MZN ${number(metrics.todayCosts, 2)}`} icon={<Wallet />} iconClass={KPI_ICON_CLASS} loading={loadingTile} className={DASHBOARD_CARD_CLASS}>
              <Delta current={metrics.todayCosts} previous={metrics.yesterdayCosts} upIsGood={false} label="vs ontem" />
              <p className="mt-1 text-xs text-[#9AA4BA]">7 dias: MZN {number(metrics.weekCosts, 2)}</p>
            </KpiTile>
          </div>
        </Section>

        <Section id="producao" title="Produção e consumo" icon={<ChartNoAxesCombined className="h-4 w-4" />} right={<span aria-live="polite">{rangeText}</span>}>
          <div className={`grid gap-3 xl:grid-cols-2 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <ChartCard className={DASHBOARD_CARD_CLASS}>{service === 'broilers'
              ? <TimelineChart title="Mortalidade diária" subtitle={`Aves mortas · ${rangeText}`} data={series.mortes} unit=" aves" valueLabel="Mortes" decimals={0} empty="Sem mortalidade registada neste período." color="#D96970" />
              : <TimelineChart title="Produção de ovos" subtitle={`Registos · ${rangeText}`} data={series.ovos} valueLabel="Ovos" decimals={0} empty="Ainda não há dados de postura neste período." />}</ChartCard>
            <ChartCard className={DASHBOARD_CARD_CLASS}><TimelineChart title="Consumo de ração" subtitle={`Consumo diário em kg · ${rangeText}`} data={series['ração']} unit=" kg" valueLabel="Ração" decimals={1} empty="Ainda não há dados de consumo neste período." color="#1E9E7E" /></ChartCard>
          </div>
        </Section>

        <Section id="manejo" title="Manejo diário" icon={<ClipboardList className="h-4 w-4" />} right={<><span>{rangeText}</span><Link href="/modules/daily-management" className="font-semibold text-brand-ink hover:underline">Abrir manejo →</Link></>}>
          <div className={`space-y-3 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <KpiTile label="Registos de manejo" value={loading ? '—' : number(managementMetrics.recordCount)} icon={<ClipboardList />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">Observações e medições no período</p>
              </KpiTile>
              <KpiTile label="Água registada no manejo" value={loading || !managementMetrics.hasWater ? '—' : `${number(managementMetrics.waterLiters, 1)} L`} icon={<Droplets />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">{managementMetrics.hasWater ? 'Total de registos de água no período' : 'Sem medições de água no período'}</p>
              </KpiTile>
              <KpiTile label="Último peso observado" value={loading || !managementMetrics.latestWeight ? '—' : `${number(numeric(managementMetrics.latestWeight.average_weight_grams), 0)} g`} icon={<Scale />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">{managementMetrics.latestWeight ? `Manejo · ${shortDate(dateOf(managementMetrics.latestWeight))}${managementMetrics.latestWeight.weight_uniformity != null ? ` · uniformidade ${number(numeric(managementMetrics.latestWeight.weight_uniformity), 1)}%` : ''}` : 'Sem pesagens de manejo no período'}</p>
              </KpiTile>
              <KpiTile label="Mortalidade registada no manejo" value={loading ? '—' : number(managementMetrics.mortality)} icon={<AlertTriangle />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">Detalhe da origem; não é somado outra vez ao KPI global</p>
              </KpiTile>
              <KpiTile label="Qualidade da água (último registo)" value={loading ? '—' : managementMetrics.latestWaterStatus ?? '—'} icon={<Droplets />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">Estado informado durante o manejo</p>
              </KpiTile>
            </div>
            <ChartCard className={DASHBOARD_CARD_CLASS}>
              <TimelineChart title="Consumo de água registado no manejo" subtitle={`Litros por dia · ${rangeText}`} data={series.águaManejo} unit=" L" valueLabel="Água" decimals={1} empty="Ainda não há registos de água neste período." color="#00A9C9" />
            </ChartCard>
          </div>
        </Section>

        <Section id="classificacao" title="Análise da classificação" icon={<Scale className="h-4 w-4" />} right={<><span>{rangeText}</span><Link href="/modules/production/classification" className="font-semibold text-brand-ink hover:underline">Ver classificações →</Link></>}>
          <div className={`space-y-4 ${refetching ? 'opacity-70 transition-opacity' : ''}`}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <KpiTile label="Registos de classificação" value={loading ? '—' : number(classificationStats.classificationCount)} icon={<Activity />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">No período e exploração selecionados</p>
              </KpiTile>
              <KpiTile label="Unidades classificadas" value={loading ? '—' : number(classificationStats.totalUnits)} icon={<Egg />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                <p className="text-xs text-[#9AA4BA]">Ovos e aves distribuídos por classe</p>
              </KpiTile>
              <KpiTile label="Valor potencial de venda" value={loading ? '—' : classificationStats.hasPrices ? `MZN ${number(classificationStats.totalValue, 2)}` : '—'} icon={<Wallet />} iconClass={KPI_ICON_CLASS} loading={loading || refetching} className={DASHBOARD_CARD_CLASS}>
                {classificationStats.hasPrices
                  ? <p className="text-xs text-[#6B7488]">Preço médio: MZN {number(classificationStats.totalValue / classificationStats.pricedUnits, 2)} por unidade</p>
                  : <p className="text-xs text-[#9AA4BA]">Registe preços por classe para calcular o valor</p>}
              </KpiTile>
            </div>

            <ChartCard className={DASHBOARD_CARD_CLASS}>
              <div className="mb-4">
                <h3 className="font-bold text-[#3A4256]">{classificationStats.hasPrices ? 'Valor estimado por classe' : 'Quantidade por classe'}</h3>
                <p className="mt-1 text-xs text-[#6B7488]">Principais classes no período selecionado · até 8 classes</p>
              </div>
              {loading ? <div className="flex h-40 items-center justify-center text-sm text-[#6B7488]">A carregar classificações…</div>
                : classificationStats.classes.length === 0 ? <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-lg bg-[#F4F7FE] text-center text-sm text-[#6B7488]">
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
                          <p className="truncate text-sm font-semibold text-[#3A4256]" title={item.label}>{item.label}</p>
                          <p className="text-xs text-[#6B7488]">{number(item.quantity)} unidades classificadas</p>
                        </div>
                        <div className="shrink-0 text-right">
                          {classificationStats.hasPrices
                            ? <><p className="text-sm font-bold tabular-nums text-[#1E7F66]">MZN {number(item.value, 2)}</p>{item.pricedUnits > 0 && <p className="text-xs text-[#6B7488]">MZN {number(item.value / item.pricedUnits, 2)} por unidade</p>}</>
                            : <p className="text-sm font-bold tabular-nums text-[#3A4256]">{number(item.quantity)} unidades</p>}
                        </div>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF1FB]" role="img" aria-label={`${item.label}: ${classificationStats.hasPrices ? `MZN ${number(item.value, 2)}` : `${number(item.quantity)} unidades`}`}>
                        <div className="h-full rounded-full bg-[#2FB394] transition-[width]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  })}
                  {classificationStats.hasPrices && <p className="border-t border-[#EDF1FB] pt-3 text-xs text-[#6B7488]">
                    Valor calculado com os preços guardados nas classificações; não representa vendas confirmadas.
                    {classificationStats.pricedUnits < classificationStats.totalUnits && ` Parcial: ${number(Math.max(0, classificationStats.totalUnits - classificationStats.pricedUnits))} unidades sem preço.`}
                  </p>}
                </div>}
            </ChartCard>
          </div>
        </Section>

        <Section id="custos" title="Custos e valorização" badge="MZN" icon={<Wallet className="h-4 w-4" />} right={<span>Segue o período da barra de topo</span>}>
          <ValuationPanel data={valuation} loading={valuationLoading} error={valuationError} service={service} filters={filters} onFilters={setFilters} onSavePrices={savePrices} followsBar />
        </Section>

        {(service === 'all' || service === 'layers' || service === 'breeders') && <Section id="postura" title="Análise de postura" badge="MZN" icon={<Egg className="h-4 w-4" />} right={<Link href="/modules/production/laying-rate" className="font-semibold text-brand-ink hover:underline">Ver taxa detalhada</Link>}>
          {selectedBatchType && selectedBatchType !== 'layers' && selectedBatchType !== 'breeders'
            ? <p className="rounded-xl border border-dashed border-[#D9DEDC] bg-white px-5 py-6 text-center text-sm text-[#6B7488]">O lote escolhido em “Custos e valorização” não é de poedeiras. Escolha “Todos os lotes” ou um lote de postura para ver esta análise.</p>
            : <LayersAnalysisPanel from={filters.from} to={filters.to} batch={filters.batch} onPricesSaved={refreshValuation} />}
        </Section>}

        <Section id="acesso" title="Acesso rápido" icon={<Activity className="h-4 w-4" />}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{quickLinks.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} className="group flex items-center gap-3 rounded-xl border border-[#E7EAE5] bg-white p-3 transition hover:border-primary/40 hover:bg-[#FCFDFB]"><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${KPI_ICON_CLASS}`}><Icon className="h-4 w-4" /></span><span className="text-sm font-semibold text-[#3A4256]">{item.name}</span><span className="ml-auto text-[#6B7488] transition group-hover:translate-x-1">→</span></Link>})}</div>
        </Section>

        <Section id="frota" title="Frota e telemetria" icon={<Truck className="h-4 w-4" />}>
          <WialonMapPanel />
        </Section>
        </div>
        </div>
      </main>
    </div>
  </div>
}