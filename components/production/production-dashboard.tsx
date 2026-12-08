'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, Bird, ClipboardList, Egg, FileText, Wheat } from 'lucide-react'
import LayersAnalysisPanel from '@/components/dashboard/layers-analysis-panel'
import BroilersAnalysisPanel from '@/components/dashboard/broilers-analysis-panel'
import { CLIENT_PAGE_SIZE, getClientJson, pagedEndpoint } from '@/lib/client-data'

type Cohort = 'all' | 'layers' | 'broilers'
type Period = 7 | 30 | 90 | 365 | 'custom'
type BatchOption = { id: string; code: string; birdType: string; status: string }

const periods: { days: Exclude<Period, 'custom'>; label: string }[] = [
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
  { days: 90, label: '90 dias' },
  { days: 365, label: '1 ano' },
]
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const inputClass = 'h-10 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm text-[#272D3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const filterButton = (active: boolean) => {
  const base = 'rounded-full border px-3.5 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
  return active ? `${base} border-transparent bg-brand-tint-strong text-brand-ink` : `${base} border-[#E3E9F5] bg-white text-[#3A4256] hover:bg-[#F4F7FE]`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function ProductionDashboard() {
  const [cohort, setCohort] = useState<Cohort>('all')
  const [period, setPeriod] = useState<Period>(30)
  const [to, setTo] = useState(today)
  const [from, setFrom] = useState(() => addDays(today(), -29))
  const [batchId, setBatchId] = useState('')
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loadingBatches, setLoadingBatches] = useState(true)
  const [batchError, setBatchError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function loadBatches() {
      setLoadingBatches(true)
      setBatchError('')
      try {
        const all: BatchOption[] = []
        for (let offset = 0; offset < CLIENT_PAGE_SIZE * 20; offset += CLIENT_PAGE_SIZE) {
          const payload: unknown = await getClientJson(pagedEndpoint('/api/batches', offset), 0)
          if (!Array.isArray(payload)) throw new Error('A resposta dos lotes não tem o formato esperado.')
          const rows = payload.filter(isRecord)
          for (const row of rows) {
            const id = typeof row.id === 'string' ? row.id : ''
            const birdType = typeof row.bird_type === 'string' ? row.bird_type : ''
            if (!id || !['layers', 'breeders', 'broilers'].includes(birdType)) continue
            all.push({
              id,
              code: String(row.batch_code || id),
              birdType,
              status: String(row.status || ''),
            })
          }
          if (payload.length < CLIENT_PAGE_SIZE) break
        }
        if (!cancelled) setBatches(all)
      } catch (error) {
        if (!cancelled) setBatchError(error instanceof Error ? error.message : 'Falha ao carregar os lotes.')
      } finally {
        if (!cancelled) setLoadingBatches(false)
      }
    }
    void loadBatches()
    return () => { cancelled = true }
  }, [])

  const selectedBatch = batches.find((row) => row.id === batchId) ?? null
  const filteredBatches = batches.filter((row) => cohort === 'all' || (cohort === 'layers' ? row.birdType !== 'broilers' : row.birdType === 'broilers'))
  const showLayers = selectedBatch ? selectedBatch.birdType !== 'broilers' : cohort !== 'broilers'
  const showBroilers = selectedBatch ? selectedBatch.birdType === 'broilers' : cohort !== 'layers'
  const rangeError = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return 'Indique um intervalo de datas válido.'
    if (from > to) return 'A data inicial não pode ser posterior à data final.'
    if (Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1 > 366) return 'O período máximo de análise é 366 dias.'
    if (to > today()) return 'A data final não pode ser futura.'
    return ''
  }, [from, to])

  function choosePeriod(days: Exclude<Period, 'custom'>) {
    const end = today()
    setPeriod(days)
    setTo(end)
    setFrom(addDays(end, -(days - 1)))
  }

  function updateFrom(value: string) {
    setPeriod('custom')
    setFrom(value)
  }

  function updateTo(value: string) {
    setPeriod('custom')
    setTo(value)
  }

  const typeLabel = cohort === 'all' ? 'Todos os tipos' : cohort === 'layers' ? 'Postura e reprodução' : 'Frangos de corte'

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-4 rounded-[20px] bg-white p-5 shadow-card sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink">Desempenho da exploração</p>
        <h1 className="mt-1 text-2xl font-bold text-[#272D3B] sm:text-3xl">Análise da produção</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#6B7488]">Acompanhe postura, crescimento, alimentação, mortalidade, custos e previsões num só lugar. Os cálculos usam os registos e os padrões das linhagens da exploração.</p>
      </div>
      <Link href="/modules/production-analysis" className="inline-flex items-center gap-2 rounded-lg border border-[#D5DDEE] bg-white px-4 py-2.5 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">
        Áreas de análise <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </header>

    <section className="space-y-4 rounded-xl border border-[#E3E9F5] bg-white p-4" aria-label="Filtros da análise de produção">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-semibold text-[#3A4256]">Produção:</span>
        {([
          { key: 'all', label: 'Tudo' },
          { key: 'layers', label: 'Postura e reprodução' },
          { key: 'broilers', label: 'Frangos de corte' },
        ] as const).map((option) => <button key={option.key} type="button" aria-pressed={cohort === option.key} className={filterButton(cohort === option.key)} onClick={() => { setCohort(option.key); setBatchId('') }}>{option.label}</button>)}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2" aria-label="Período rápido">
          {periods.map((option) => <button key={option.days} type="button" aria-pressed={period === option.days} className={filterButton(period === option.days)} onClick={() => choosePeriod(option.days)}>{option.label}</button>)}
        </div>
        <label className="space-y-1 text-xs font-medium text-[#6B7488]">De
          <input type="date" value={from} max={to} onChange={(event) => updateFrom(event.target.value)} className={`block ${inputClass}`} />
        </label>
        <label className="space-y-1 text-xs font-medium text-[#6B7488]">Até
          <input type="date" value={to} min={from} max={today()} onChange={(event) => updateTo(event.target.value)} className={`block ${inputClass}`} />
        </label>
        <label className="min-w-60 flex-1 space-y-1 text-xs font-medium text-[#6B7488]">Lote
          <select value={batchId} onChange={(event) => setBatchId(event.target.value)} disabled={loadingBatches} className={`block w-full ${inputClass} disabled:opacity-60`}>
            <option value="">{loadingBatches ? 'A carregar lotes…' : `Todos os lotes · ${typeLabel.toLowerCase()}`}</option>
            {filteredBatches.map((row) => <option key={row.id} value={row.id}>{row.code} · {row.birdType === 'broilers' ? 'Corte' : 'Postura'}{row.status === 'active' ? '' : ' · terminado'}</option>)}
          </select>
        </label>
      </div>
      {batchError && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Não foi possível carregar os lotes para filtrar: {batchError}</p>}
      {rangeError && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{rangeError}</p>}
    </section>

    {!rangeError && <div className="space-y-6">
      {showLayers && <section className="space-y-4" aria-label="Análise de postura e reprodução">
        <div className="flex items-center gap-2 border-b border-[#E3E9F5] pb-3">
          <Egg className="h-5 w-5 text-brand-ink" aria-hidden="true" />
          <div><h2 className="font-bold text-[#272D3B]">Postura e reprodução</h2><p className="text-xs text-[#6B7488]">Ovos, taxa de postura, custos, ponto de equilíbrio e previsão.</p></div>
        </div>
        <LayersAnalysisPanel from={from} to={to} batch={batchId || null} />
      </section>}

      {showBroilers && <section className="space-y-4" aria-label="Análise de frangos de corte">
        <div className="flex items-center gap-2 border-b border-[#E3E9F5] pb-3">
          <Bird className="h-5 w-5 text-brand-ink" aria-hidden="true" />
          <div><h2 className="font-bold text-[#272D3B]">Frangos de corte</h2><p className="text-xs text-[#6B7488]">Peso e curva de crescimento, conversão alimentar, mortalidade e previsão de abate.</p></div>
        </div>
        <BroilersAnalysisPanel from={from} to={to} batch={batchId || null} />
      </section>}
    </div>}

    <nav aria-label="Mais ferramentas de produção" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <QuickLink href="/modules/production/laying-rate" icon={<Activity />} title="Taxa de postura" text="Histórico diário e comparação com a genética." />
      <QuickLink href="/modules/production/classification" icon={<ClipboardList />} title="Classificação de ovos" text="Classes, quantidades e valores registados." />
      <QuickLink href="/modules/nutrition/consumption" icon={<Wheat />} title="Consumo de ração" text="Registos por lote, data e tipo de alimento." />
      <QuickLink href="/modules/production-analysis/reports" icon={<FileText />} title="Relatórios de produção" text="Consultar os registos utilizados nas análises." />
      <QuickLink href="/modules/analysis/batch-comparison" icon={<ArrowRight />} title="Comparar lotes" text="Ver diferenças de desempenho entre bandos." />
    </nav>
  </div>
}

function QuickLink({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return <Link href={href} className="flex items-start gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4 hover:border-primary/40 hover:bg-[#FCFDFB]">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand-ink [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
    <span><span className="block text-sm font-semibold text-[#3A4256]">{title}</span><span className="mt-1 block text-xs leading-5 text-[#6B7488]">{text}</span></span>
  </Link>
}
