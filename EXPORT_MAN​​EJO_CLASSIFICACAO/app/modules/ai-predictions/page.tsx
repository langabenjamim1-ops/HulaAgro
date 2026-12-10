'use client'

import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, BarChart3, Brain, Loader2, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { AreaDotChart } from '@/components/charts/area-dot-chart'
import { getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { LAYERS_ENDPOINT } from '@/components/production/layers-kit'
import { forecastTimeSeries, type PredictionObservation } from '@/lib/ai/prediction-model'

type DataRow = Record<string, unknown>
type Batch = { id: string; batch_code: string; bird_type: string; status: string }
type Metric = {
  id: string
  label: string
  unit: string
  source: 'production' | 'laying-rate'
  aggregation: 'sum' | 'average' | 'weighted-average'
  precision: number
  cohort?: 'layers'
  maxValue?: number
}
type AiRisk = {
  category: string
  level: string
  confidence: string
  title: string
  explanation: string
  horizon: string
  evidence: string[]
  affected_batches: string[]
  actions: string[]
}
type AiForecast = {
  category: string
  direction: string
  confidence: string
  title: string
  horizon: string
  explanation: string
  evidence: string[]
  affected_batches: string[]
  projected_value: number | null
  unit: string | null
}
type AiInsight = {
  category: string
  title: string
  explanation: string
  evidence: string[]
  actions: string[]
}
type AiCostCategory = { category: string; total: number; records: number; share_pct: number | null }
type AiCostAnalysis = {
  currency: string
  total: number
  records: number
  highest_spend: AiCostCategory | null
  categories: AiCostCategory[]
}
type AiPredictionResponse = {
  analysis: {
    summary: string
    overall_risk: string
    confidence: string
    risks: AiRisk[]
    forecasts: AiForecast[]
    insights: AiInsight[]
    data_gaps: string[]
    veterinary_review_required: boolean
  }
  metadata: {
    scope: string
    period: { from: string; to: string; days: number }
    data_counts: Record<string, number>
    cost_analysis: AiCostAnalysis[]
    truncated_sources: string[]
    coverage_note: string
  }
}

const metrics: Metric[] = [
  { id: 'mortality_count', label: 'Mortalidade', unit: 'aves', source: 'production', aggregation: 'sum', precision: 0 },
  { id: 'feed_consumption', label: 'Consumo de ração', unit: 'kg', source: 'production', aggregation: 'sum', precision: 1 },
  { id: 'average_weight', label: 'Peso médio', unit: 'g', source: 'production', aggregation: 'weighted-average', precision: 1 },
  { id: 'laying_rate', label: 'Taxa de postura', unit: '%', source: 'laying-rate', aggregation: 'average', precision: 1, cohort: 'layers', maxValue: 100 },
  { id: 'eggs_produced', label: 'Ovos produzidos', unit: 'ovos', source: 'production', aggregation: 'sum', precision: 0, cohort: 'layers' },
]

const periods = [30, 90, 180, 365]
const horizons = [7, 14, 30]
const API_PAGE_SIZE = 100
const MAX_API_ROWS = 1000

function maputoToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
}

function daysAgo(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10)
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' })
}

function number(value: number, precision: number) {
  return value.toLocaleString('pt-MZ', { maximumFractionDigits: precision })
}

function costCategoryLabel(value: string) {
  const labels: Record<string, string> = {
    feed: 'Ração e nutrição',
    health: 'Saúde / veterinária',
    operational: 'Outros operacionais',
    personnel: 'Pessoal',
    utilities: 'Energia e água',
    cleaning: 'Limpeza',
    bedding: 'Cama / forração',
    fuel_supplies: 'Combustível e consumíveis',
    deliveries: 'Entregas',
    packaging: 'Embalagens',
    labor: 'Mão de obra',
    maintenance: 'Manutenção',
    other: 'Outros',
  }
  return labels[value.toLowerCase()] ?? value
}

function isAiCostAnalysis(value: unknown): value is AiCostAnalysis[] {
  return Array.isArray(value) && value.every((item) =>
    !!item && typeof item === 'object'
    && typeof item.currency === 'string'
    && typeof item.total === 'number'
    && typeof item.records === 'number'
    && Array.isArray(item.categories)
    && (item.highest_spend === null || typeof item.highest_spend === 'object'),
  )
}

function isAiPredictionResponse(value: unknown): value is AiPredictionResponse {
  if (!value || typeof value !== 'object') return false
  const result = value as Partial<AiPredictionResponse>
  return !!result.analysis && typeof result.analysis.summary === 'string'
    && Array.isArray(result.analysis.risks) && Array.isArray(result.analysis.forecasts)
    && Array.isArray(result.analysis.insights) && Array.isArray(result.analysis.data_gaps) && !!result.metadata
    && typeof result.metadata.scope === 'string' && Array.isArray(result.metadata.cost_analysis)
    && Array.isArray(result.metadata.truncated_sources)
}

function riskTone(level: string) {
  if (level === 'crítico' || level === 'elevado') return 'border-[#C65353]/30 bg-[#FBF2F1] text-[#C65353]'
  if (level === 'moderado') return 'border-amber-200 bg-amber-50 text-amber-800'
  if (level === 'baixo') return 'border-[#34472D]/25 bg-[#EDF2E8] text-[#34472D]'
  return 'border-[#E5E8E2] bg-[#F8F9F6] text-[#737B72]'
}

function aggregateDaily(rows: DataRow[], metric: Metric): PredictionObservation[] {
  const grouped = new Map<string, { total: number; weight: number }>()

  for (const row of rows) {
    const date = typeof row.record_date === 'string' ? row.record_date.slice(0, 10) : ''
    const rawValue = row[metric.id]
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || rawValue === null || rawValue === undefined || rawValue === '') continue
    const value = Number(rawValue)
    if (!Number.isFinite(value) || value < 0) continue

    const sampleSize = metric.aggregation === 'weighted-average' ? Number(row.sample_size) : 1
    const weight = Number.isFinite(sampleSize) && sampleSize > 0 ? sampleSize : 1
    const entry = grouped.get(date) ?? { total: 0, weight: 0 }
    entry.total += value * (metric.aggregation === 'sum' ? 1 : weight)
    entry.weight += metric.aggregation === 'sum' ? 1 : weight
    grouped.set(date, entry)
  }

  return [...grouped.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, value]) => ({
      date,
      value: metric.aggregation === 'sum' ? value.total : value.total / value.weight,
    }))
}

async function loadProductionRows(metric: Metric, batchId: string, from: string, activeBatchIds: Set<string>) {
  const params = new URLSearchParams({ from, active_only: 'true' })
  if (metric.cohort) params.set('cohort', metric.cohort)
  if (batchId) params.set('batch_id', batchId)
  const baseUrl = `/api/production?${params.toString()}`
  const rows: DataRow[] = []
  let truncated = false

  for (let offset = 0; offset < MAX_API_ROWS; offset += API_PAGE_SIZE) {
    const page: unknown = await getClientJson(pagedEndpoint(baseUrl, offset, API_PAGE_SIZE), 0)
    if (!Array.isArray(page)) throw new Error('Formato de registos de produção inválido.')
    rows.push(...page.filter((row): row is DataRow => !!row && typeof row === 'object'))
    if (page.length < API_PAGE_SIZE) break
    if (offset + API_PAGE_SIZE >= MAX_API_ROWS) truncated = true
  }

  const activeRows = rows.filter((row) => {
    const rowBatchId = typeof row.batch_id === 'string' ? row.batch_id : ''
    return batchId ? rowBatchId === batchId : activeBatchIds.has(rowBatchId)
  })
  return { rows: activeRows, truncated }
}

async function loadLayingRate(batchId: string, from: string, to: string) {
  const params = new URLSearchParams({ from, to, active_only: 'true' })
  if (batchId) params.set('batch', batchId)
  const payload = await getClientJson<{ series?: { dates?: unknown; rate?: unknown } }>(`${LAYERS_ENDPOINT}?${params.toString()}`, 0)
  const dates = payload.series?.dates
  const rates = payload.series?.rate
  if (!Array.isArray(dates) || !Array.isArray(rates)) throw new Error('Formato da análise de postura inválido.')
  return dates.flatMap((date, index) => {
    const rate = rates[index]
    return typeof date === 'string' && rate !== null && rate !== undefined
      ? [{ record_date: date, laying_rate: rate }]
      : []
  })
}

export default function AIPredictionsPage() {
  const [metricId, setMetricId] = useState(metrics[0].id)
  const [batchId, setBatchId] = useState('')
  const [periodDays, setPeriodDays] = useState(90)
  const [horizon, setHorizon] = useState(7)
  const [batches, setBatches] = useState<Batch[]>([])
  const [batchesTruncated, setBatchesTruncated] = useState(false)
  const [batchLoading, setBatchLoading] = useState(true)
  const [batchError, setBatchError] = useState('')
  const [records, setRecords] = useState<DataRow[]>([])
  const [truncated, setTruncated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [error, setError] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [aiResult, setAiResult] = useState<AiPredictionResponse | null>(null)
  const [costAnalysisFallback, setCostAnalysisFallback] = useState<AiCostAnalysis[] | null>(null)

  const metric = metrics.find((item) => item.id === metricId) ?? metrics[0]
  const availableBatches = useMemo(
    () => batches.filter((batch) => batch.status === 'active' && (!metric.cohort || ['layers', 'breeders'].includes(batch.bird_type))),
    [batches, metric.cohort],
  )
  const activeBatchIds = useMemo(
    () => new Set(availableBatches.map((batch) => batch.id)),
    [availableBatches],
  )
  const selectedBatchId = availableBatches.some((batch) => batch.id === batchId) ? batchId : ''
  const today = maputoToday()
  const from = daysAgo(today, periodDays - 1)

  useEffect(() => {
    setAiResult(null)
    setAiError('')
  }, [horizon, periodDays, selectedBatchId])

  useEffect(() => {
    let cancelled = false
    setBatchLoading(true)
    const loadBatches = async () => {
      const rows: Batch[] = []
      let truncated = false
      for (let offset = 0; offset < MAX_API_ROWS; offset += API_PAGE_SIZE) {
        const page: unknown = await getClientJson(pagedEndpoint(`/api/batches?active_only=true`, offset, API_PAGE_SIZE), 0)
        if (!Array.isArray(page)) throw new Error('Formato da lista de lotes inválido.')
        rows.push(...page.filter((item): item is Batch =>
          !!item && typeof item === 'object' &&
          typeof (item as Batch).id === 'string' &&
          typeof (item as Batch).batch_code === 'string' &&
          typeof (item as Batch).bird_type === 'string' &&
          typeof (item as Batch).status === 'string',
        ))
        if (page.length < API_PAGE_SIZE) break
        if (offset + API_PAGE_SIZE >= MAX_API_ROWS) truncated = true
      }
      return { rows, truncated }
    }

    loadBatches()
      .then(({ rows, truncated }) => {
        if (!cancelled) {
          setBatches(rows)
          setBatchesTruncated(truncated)
          setBatchError('')
        }
      })
      .catch((cause) => {
        if (!cancelled) setBatchError(cause instanceof Error ? cause.message : 'Não foi possível carregar os lotes.')
      })
      .finally(() => { if (!cancelled) setBatchLoading(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (batchLoading) return
    if (batchError) {
      setLoading(false)
      setError(batchError)
      return
    }

    setLoading(true)
    setError('')
    setRecords([])
    setTruncated(false)

    const request = metric.source === 'laying-rate'
      ? loadLayingRate(selectedBatchId, from, today).then((rows) => ({ rows: rows as DataRow[], truncated: false }))
      : availableBatches.length === 0
        ? Promise.resolve({ rows: [] as DataRow[], truncated: false })
        : loadProductionRows(metric, selectedBatchId, from, activeBatchIds)

    request
      .then((result) => {
        if (!cancelled) {
          setRecords(result.rows)
          setTruncated(result.truncated)
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setRecords([])
          setError(cause instanceof Error ? cause.message : 'Falha ao carregar os dados para a previsão.')
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [activeBatchIds, availableBatches.length, batchError, batchLoading, from, metric, refreshKey, selectedBatchId, today])

  const history = useMemo(() => aggregateDaily(records, metric), [records, metric])
  const forecast = useMemo(
    () => forecastTimeSeries(history, { asOfDate: today, horizon, precision: metric.precision, maxValue: metric.maxValue }),
    [history, horizon, metric.maxValue, metric.precision, today],
  )
  const latest = history[history.length - 1] ?? null
  const recent = history.slice(-7)
  const recentAverage = recent.length ? recent.reduce((sum, point) => sum + point.value, 0) / recent.length : null
  const summary = useMemo(() => {
    if (!forecast.ready || forecast.points.length === 0) return null
    if (metric.aggregation === 'sum') {
      return {
        label: `Total previsto · próximos ${horizon} dias`,
        expected: forecast.points.reduce((sum, point) => sum + point.expected, 0),
        low: forecast.points.reduce((sum, point) => sum + point.low, 0),
        high: forecast.points.reduce((sum, point) => sum + point.high, 0),
        comparison: recentAverage === null ? null : recentAverage * horizon,
      }
    }
    const last = forecast.points[forecast.points.length - 1]
    return {
      label: `Estimativa · daqui a ${horizon} dias`,
      expected: last.expected,
      low: last.low,
      high: last.high,
      comparison: latest?.value ?? null,
    }
  }, [forecast, horizon, latest, metric.aggregation, recentAverage])

  const chartData = useMemo(() => {
    const actual = history.slice(-60).map((point) => ({
      label: formatDate(point.date),
      value: point.value,
      target: null as number | null,
    }))
    if (!forecast.ready || actual.length === 0) return actual
    actual[actual.length - 1].target = actual[actual.length - 1].value
    return [
      ...actual,
      ...forecast.points.map((point) => ({
        label: formatDate(point.date),
        value: null,
        target: point.expected,
      })),
    ]
  }, [forecast, history])

  function refresh() {
    invalidateClientData('/api/production')
    invalidateClientData('/api/batches')
    invalidateClientData(LAYERS_ENDPOINT)
    setRefreshKey((value) => value + 1)
  }

  async function generateAiAnalysis() {
    setAiLoading(true)
    setAiError('')
    setAiResult(null)
    setCostAnalysisFallback(null)
    try {
      const response = await fetch('/api/ai/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period_days: periodDays, horizon_days: horizon, batch_id: selectedBatchId || null }),
      })
      const payload: unknown = await response.json()
      const errorMessage = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : 'Não foi possível gerar a análise com IA.'
      if (!response.ok) {
        if (payload && typeof payload === 'object' && 'cost_analysis' in payload && isAiCostAnalysis(payload.cost_analysis)) {
          setCostAnalysisFallback(payload.cost_analysis)
        }
        throw new Error(errorMessage)
      }
      if (!isAiPredictionResponse(payload)) throw new Error('A resposta da IA está incompleta. Tente novamente.')
      setAiResult(payload)
    } catch (cause) {
      setAiError(cause instanceof Error ? cause.message : 'Falha ao gerar a análise com IA.')
    } finally {
      setAiLoading(false)
    }
  }

  const trendIcon = forecast.trend === 'descida' ? TrendingDown : forecast.trend === 'subida' ? TrendingUp : Activity
  const TrendIcon = trendIcon
  const changePercent = summary?.comparison && summary.comparison > 0
    ? ((summary.expected - summary.comparison) / summary.comparison) * 100
    : null

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 border-b border-[#E5E8E2] pb-4 sm:flex-row sm:items-center">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#637C45]">Análise integrada do histórico da exploração</p>
        <h1 className="font-heading mt-1 text-2xl font-semibold tracking-tight text-[#292F29]">Previsões com IA</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-[#737B72]">A IA analisa produção, postura, crescimento, peso, saúde, ambiência e gestão para revelar previsões e oportunidades da exploração.</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={generateAiAnalysis} disabled={aiLoading || batchLoading} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60">
          {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
          {aiLoading ? 'A analisar histórico…' : 'Analisar com IA'}
        </button>
        <button type="button" onClick={refresh} disabled={loading || batchLoading || aiLoading} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#E5E8E2] bg-white px-4 text-sm font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8] disabled:opacity-60">
          <RefreshCw className={`h-4 w-4 ${loading || batchLoading ? 'animate-spin' : ''}`} />Atualizar dados
        </button>
      </div>
    </section>
    <p className="text-xs leading-5 text-[#737B72]">A análise é executada apenas quando solicita. Envia métricas agregadas da produção, saúde, ambiência, custos, compras, stock e folha; não envia notas livres nem dados pessoais.</p>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Indicadores previstos">
      {metrics.map((item) => {
        const active = metricId === item.id
        return <button key={item.id} type="button" aria-pressed={active} disabled={aiLoading} onClick={() => setMetricId(item.id)} className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 ${active ? 'border-primary bg-[#EDF2E8]/70 ring-1 ring-primary/20' : 'border-[#E5E8E2] bg-white hover:border-[#637C45]/50 hover:bg-[#EDF2E8]/35'}`}>
          <span className={`text-[11px] font-medium uppercase tracking-wider ${active ? 'text-[#34472D]' : 'text-[#737B72]'}`}>{item.label}</span>
          <span className="mt-2 block text-2xl font-semibold tabular-nums text-[#292F29]">
            {active && !loading && !error && latest ? number(latest.value, item.precision) : '—'}
            <span className="ml-1 text-xs font-medium text-[#737B72]">{item.unit}</span>
          </span>
          <span className="mt-1.5 block text-xs text-[#737B72]">{active && !loading && !error && latest ? `Último registo · ${formatDate(latest.date)}` : 'Ver previsão'}</span>
        </button>
      })}
    </section>

    <section className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E5E8E2] bg-white p-4">
      <label className="min-w-[220px] flex-1 space-y-1 text-xs font-medium uppercase tracking-wider text-[#737B72]">
        Lote
        <select value={selectedBatchId} onChange={(event) => setBatchId(event.target.value)} disabled={aiLoading || batchLoading || availableBatches.length === 0} className="mt-1 h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm font-normal normal-case tracking-normal text-[#292F29]">
          <option value="">Todos os lotes ativos</option>
          {availableBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_code}</option>)}
        </select>
      </label>
      <label className="min-w-[150px] space-y-1 text-xs font-medium uppercase tracking-wider text-[#737B72]">
        Histórico
        <select value={periodDays} onChange={(event) => setPeriodDays(Number(event.target.value))} disabled={aiLoading} className="mt-1 h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm font-normal normal-case tracking-normal text-[#292F29]">
          {periods.map((days) => <option key={days} value={days}>{days} dias</option>)}
        </select>
      </label>
      <div className="space-y-1">
        <span className="block text-xs font-medium uppercase tracking-wider text-[#737B72]">Período previsto</span>
        <div className="mt-1 flex rounded-lg border border-[#E5E8E2] bg-[#F8F9F6] p-0.5" role="group" aria-label="Período previsto">
          {horizons.map((days) => <button key={days} type="button" aria-pressed={horizon === days} disabled={aiLoading} onClick={() => setHorizon(days)} className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${horizon === days ? 'bg-primary text-white' : 'text-[#737B72] hover:bg-[#EDF2E8] hover:text-[#292F29]'}`}>{days} dias</button>)}
        </div>
      </div>
    </section>

    {availableBatches.length === 0 && !batchLoading && !batchError && <p role="status" className="rounded-xl border border-[#E5E8E2] bg-white p-4 text-sm text-[#737B72]">Não existem lotes ativos para gerar previsões. Crie ou ative um lote e registe os dados diários.</p>}
    {batchesTruncated && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">A lista foi limitada aos 1.000 lotes ativos mais recentes.</p>}
    {truncated && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Foram considerados os 1.000 registos mais recentes dentro do período selecionado.</p>}

    {aiError && <p role="alert" className="rounded-xl border border-[#C65353]/30 bg-[#FBF2F1] p-4 text-sm text-[#C65353]">{aiError}</p>}
    {!aiResult && costAnalysisFallback !== null && <section className="rounded-xl border border-[#E5E8E2] bg-white p-4" aria-label="Resumo de custos disponível sem análise Gemini">
      <h3 className="font-heading text-sm font-semibold text-[#292F29]">Despesas registadas no período</h3>
      <p className="mt-1 text-xs text-[#737B72]">A IA não concluiu a análise, mas o ranking de custos foi calculado. Totais separados por moeda:</p>
      {costAnalysisFallback.length === 0
        ? <p className="mt-3 text-sm text-[#737B72]">Não há custos registados neste período para analisar.</p>
        : <ul className="mt-3 space-y-2">
          {costAnalysisFallback.map((currency) => <li key={currency.currency} className="text-sm text-[#292F29]">
            {currency.currency}: maior despesa — <strong>{currency.highest_spend ? costCategoryLabel(currency.highest_spend.category) : 'sem custos positivos'}</strong>
            {currency.highest_spend && <> ({number(currency.highest_spend.total, 2)}, {currency.highest_spend.share_pct ?? 0}% do total)</>}
          </li>)}
        </ul>}
    </section>}
    {aiLoading && <div role="status" className="flex items-center gap-3 rounded-xl border border-[#E5E8E2] bg-white p-5 text-sm text-[#737B72]"><Loader2 className="h-5 w-5 animate-spin text-primary" />A cruzar o histórico operacional com a IA integrada…</div>}
    {aiResult && <section className="space-y-5 rounded-xl border border-[#E5E8E2] bg-white p-5 sm:p-6" aria-label="Análise integrada com IA">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
        <div>
          <div className="flex items-center gap-2 text-primary"><Brain className="h-5 w-5" /><h2 className="font-heading text-lg font-semibold text-[#292F29]">Análise integrada com IA</h2></div>
          <p className="mt-1 text-sm text-[#737B72]">{aiResult.metadata.scope} · {aiResult.metadata.period.days} dias de histórico · previsão de {horizon} dias</p>
        </div>
        <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold capitalize ${riskTone(aiResult.analysis.overall_risk)}`}>Risco geral: {aiResult.analysis.overall_risk}</span>
      </header>
      <p className="text-sm leading-6 text-[#292F29]">{aiResult.analysis.summary}</p>
      <div className="flex flex-wrap gap-2 text-xs text-[#737B72]" aria-label="Cobertura de dados da análise">
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Ambiência: {aiResult.metadata.data_counts.environmental_readings}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Produção/consumo: {aiResult.metadata.data_counts.production_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Saúde: {aiResult.metadata.data_counts.health_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Baixas: {aiResult.metadata.data_counts.loss_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Vacinação: {aiResult.metadata.data_counts.vaccination_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Custos: {aiResult.metadata.data_counts.cost_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Compras: {aiResult.metadata.data_counts.purchase_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Stock: {aiResult.metadata.data_counts.medication_items}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Folha: {aiResult.metadata.data_counts.payroll_records}</span>
        <span className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1">Pessoal: {aiResult.metadata.data_counts.employee_records}</span>
      </div>

      <section className="rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] p-4" aria-label="Análise de custos">
        <h3 className="font-heading text-sm font-semibold text-[#292F29]">Onde está a maior despesa</h3>
        <p className="mt-1 text-xs text-[#737B72]">Custos registados no período, separados por moeda. Compras são apresentadas à IA como contexto separado para evitar dupla contagem.</p>
        {aiResult.metadata.cost_analysis.length === 0
          ? <p className="mt-3 text-sm text-[#737B72]">Não há custos registados neste período para analisar.</p>
          : <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {aiResult.metadata.cost_analysis.map((currency) => <article key={currency.currency} className="rounded-lg border border-[#E5E8E2] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#737B72]">{currency.currency} · total {number(currency.total, 2)}</p>
                  {currency.highest_spend
                    ? <h4 className="mt-1 font-semibold text-[#292F29]">Maior despesa: {costCategoryLabel(currency.highest_spend.category)}</h4>
                    : <h4 className="mt-1 font-semibold text-[#292F29]">Sem despesas categorizadas</h4>}
                </div>
                {currency.highest_spend && <span className="shrink-0 rounded-md bg-[#EDF2E8] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#34472D]">{number(currency.highest_spend.total, 2)} · {currency.highest_spend.share_pct ?? 0}%</span>}
              </div>
              <ol className="mt-3 space-y-2">
                {currency.categories.map((category, index) => <li key={category.category} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-[#292F29]">{index + 1}. {costCategoryLabel(category.category)} <span className="text-xs text-[#737B72]">({category.records} reg.)</span></span>
                  <span className="shrink-0 font-semibold tabular-nums text-[#292F29]">{number(category.total, 2)} <span className="text-xs font-normal text-[#737B72]">{category.share_pct === null ? '' : `${category.share_pct}%`}</span></span>
                </li>)}
              </ol>
            </article>)}
          </div>}
      </section>

      {aiResult.analysis.insights.length > 0 && <div>
        <h3 className="font-heading mb-3 text-sm font-semibold text-[#292F29]">Insights da exploração</h3>
        <div className="grid gap-3 lg:grid-cols-2">
          {aiResult.analysis.insights.map((item, index) => <article key={`${item.category}-${index}`} className="rounded-xl border border-[#E5E8E2] bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#637C45]">{item.category}</p>
            <h4 className="mt-1 font-semibold text-[#292F29]">{item.title}</h4>
            <p className="mt-2 text-sm leading-5 text-[#737B72]">{item.explanation}</p>
            {item.evidence.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#737B72]">{item.evidence.map((entry, itemIndex) => <li key={itemIndex}>{entry}</li>)}</ul>}
            {item.actions.length > 0 && <ul className="mt-3 list-inside list-disc space-y-1 rounded-lg bg-[#EDF2E8]/60 p-3 text-xs text-[#292F29]">{item.actions.map((action, itemIndex) => <li key={itemIndex}>{action}</li>)}</ul>}
          </article>)}
        </div>
      </div>}

      {aiResult.analysis.risks.length > 0 && <div>
        <h3 className="font-heading mb-3 text-sm font-semibold text-[#292F29]">Riscos e sinais a acompanhar</h3>
        <div className="grid gap-3 lg:grid-cols-2">
          {aiResult.analysis.risks.map((risk, index) => <article key={`${risk.category}-${index}`} className="rounded-xl border border-[#E5E8E2] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">{risk.category} · {risk.horizon}</p><h4 className="mt-1 font-semibold text-[#292F29]">{risk.title}</h4></div>
              <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${riskTone(risk.level)}`}>{risk.level} · confiança {risk.confidence}</span>
            </div>
            <p className="mt-2 text-sm leading-5 text-[#737B72]">{risk.explanation}</p>
            {risk.affected_batches.length > 0 && <p className="mt-2 text-xs text-[#737B72]">Lotes: {risk.affected_batches.join(', ')}</p>}
            {risk.evidence.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#737B72]">{risk.evidence.map((entry, itemIndex) => <li key={itemIndex}>{entry}</li>)}</ul>}
            {risk.actions.length > 0 && <div className="mt-3 rounded-lg bg-[#EDF2E8]/60 p-3"><p className="mb-1 text-xs font-semibold text-[#34472D]">Ações sugeridas</p><ul className="list-inside list-disc space-y-1 text-xs text-[#292F29]">{risk.actions.map((action, itemIndex) => <li key={itemIndex}>{action}</li>)}</ul></div>}
          </article>)}
        </div>
      </div>}

      {aiResult.analysis.forecasts.length > 0 && <div>
        <h3 className="font-heading mb-3 text-sm font-semibold text-[#292F29]">Tendências previstas</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {aiResult.analysis.forecasts.map((item, index) => <article key={`${item.category}-${index}`} className="rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#637C45]">{item.category} · {item.horizon}</p>
            <h4 className="mt-1 font-semibold text-[#292F29]">{item.title}</h4>
            <p className="mt-2 text-sm leading-5 text-[#737B72]">{item.explanation}</p>
            <p className="mt-2 text-xs capitalize text-[#737B72]">Tendência: {item.direction} · confiança {item.confidence}</p>
            {item.projected_value !== null && item.unit && <p className="mt-2 text-sm font-semibold tabular-nums text-[#34472D]">Estimativa: {number(item.projected_value, item.projected_value >= 100 ? 0 : 1)} {item.unit}</p>}
            {item.affected_batches.length > 0 && <p className="mt-2 text-xs text-[#737B72]">Lotes: {item.affected_batches.join(', ')}</p>}
            {item.evidence.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#737B72]">{item.evidence.map((entry, itemIndex) => <li key={itemIndex}>{entry}</li>)}</ul>}
          </article>)}
        </div>
      </div>}

      <footer className="space-y-2 border-t border-[#E5E8E2] pt-3">
        {aiResult.analysis.data_gaps.length > 0 && <div><p className="text-xs font-semibold text-[#292F29]">Limitações dos dados</p><ul className="mt-1 list-inside list-disc text-xs text-[#737B72]">{aiResult.analysis.data_gaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul></div>}
        {aiResult.metadata.truncated_sources.length > 0 && <p role="status" className="text-xs text-amber-800">Histórico limitado para algumas fontes: {aiResult.metadata.truncated_sources.join(', ')}.</p>}
        <p className="text-xs leading-5 text-[#737B72]">{aiResult.metadata.coverage_note} Confiança geral: {aiResult.analysis.confidence}. Sinais de doença não são diagnóstico; confirma suspeitas com um veterinário. Análise baseada em registos, não em monitorização contínua.</p>
        {aiResult.analysis.veterinary_review_required && <p className="flex items-center gap-2 text-xs font-semibold text-[#C65353]"><AlertTriangle className="h-4 w-4 shrink-0" />A IA recomenda avaliação veterinária para os sinais de saúde identificados.</p>}
      </footer>
    </section>}

    {summary && <section className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-[#34472D]/20 bg-[#EDF2E8]/55 p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#34472D]">{summary.label}</p>
        <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#292F29]">{number(summary.expected, metric.precision)} <span className="text-sm font-medium text-[#737B72]">{metric.unit}</span></p>
        {changePercent !== null && <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${changePercent < 0 ? 'text-amber-700' : 'text-[#34472D]'}`}><TrendIcon className="h-3.5 w-3.5" />{changePercent > 0 ? '+' : ''}{number(changePercent, 1)}% face à referência recente</p>}
      </div>
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Intervalo estimado</p>
        <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#292F29]">{number(summary.low, metric.precision)}–{number(summary.high, metric.precision)} <span className="text-sm font-medium text-[#737B72]">{metric.unit}</span></p>
        <p className="mt-1 text-xs text-[#737B72]">Faixa aproximada; não é uma garantia.</p>
      </div>
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Confiança e amostra</p>
        <p className="mt-1.5 text-2xl font-semibold capitalize text-[#292F29]">{forecast.confidence}</p>
        <p className="mt-1 text-xs text-[#737B72]">{forecast.sampleDays} dias com registos · atualizado {forecast.lastDate ? formatDate(forecast.lastDate) : '—'}</p>
      </div>
    </section>}

    <section className="rounded-xl border border-[#E5E8E2] bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#637C45]"><BarChart3 className="h-4 w-4" /><h2 className="font-heading text-base font-semibold text-[#292F29]">{metric.label}: tendência estatística</h2></div>
          <p className="mt-1 text-sm text-[#737B72]">{selectedBatchId ? `Lote ${availableBatches.find((batch) => batch.id === selectedBatchId)?.batch_code}` : 'Todos os lotes ativos'} · últimos {periodDays} dias</p>
        </div>
        <div className="rounded-lg border border-[#E5E8E2] bg-[#F8F9F6] px-3 py-1.5 text-right">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Dias com dados</span>
          <p className="text-base font-semibold tabular-nums text-[#292F29]">{history.length}</p>
        </div>
      </div>

      {loading ? <div className="flex h-64 items-center justify-center gap-2 text-sm text-[#737B72]"><RefreshCw className="h-4 w-4 animate-spin" />A carregar histórico…</div>
        : error ? <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>
          : history.length === 0 ? <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E8E2] bg-[#F8F9F6] text-center"><Activity className="h-8 w-8 text-[#737B72]" /><p className="mt-3 text-sm font-medium text-[#292F29]">Ainda não há dados para esta previsão.</p><p className="mt-1 text-xs text-[#737B72]">Registe {metric.label.toLowerCase()} no período selecionado e tente novamente.</p></div>
            : <>
              {!forecast.ready && <p role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{forecast.reason}</p>}
              <AreaDotChart valueLabel="Registado" targetLabel="Previsão" unit={` ${metric.unit}`} decimals={metric.precision} height={300} data={chartData} />
              {forecast.ready && <div className="mt-5 overflow-x-auto rounded-lg border border-[#E5E8E2]">
                <table className="w-full text-sm">
                  <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[#737B72]"><tr><th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5 text-right">Previsto</th><th className="px-4 py-2.5 text-right">Intervalo</th></tr></thead>
                  <tbody className="divide-y divide-[#E5E8E2]">{forecast.points.map((point) => <tr key={point.date} className="transition-colors hover:bg-[#F8F9F6]"><td className="px-4 py-2.5 tabular-nums text-[#292F29]">{formatDate(point.date)}</td><td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#292F29]">{number(point.expected, metric.precision)} {metric.unit}</td><td className="px-4 py-2.5 text-right tabular-nums text-[#737B72]">{number(point.low, metric.precision)}–{number(point.high, metric.precision)} {metric.unit}</td></tr>)}</tbody>
                </table>
              </div>}
            </>}
      <p className="mt-4 border-t border-[#E5E8E2] pt-3 text-xs leading-5 text-[#737B72]">Esta projeção matemática local complementa a análise integrada com IA. A previsão é uma referência, não uma garantia; a análise Gemini só é executada quando solicitada acima.</p>
    </section>
  </div>
}
