'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, GitCompareArrows } from 'lucide-react'
import { CLIENT_PAGE_SIZE, getClientJson, pagedEndpoint } from '@/lib/client-data'

type Cohort = 'layers' | 'broilers'
type Row = Record<string, unknown>
type Batch = { id: string; code: string }
type Comparison = {
  id: string
  records: number
  eggs: number
  broken: number
  feed: number
  water: number
  mortality: number
  latestWeight: number | null
  latestWeightDate: string
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const inputClass = 'h-10 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm text-[#272D3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const buttonClass = (active: boolean) => `rounded-full border px-3.5 py-1.5 text-sm font-medium ${active ? 'border-transparent bg-brand-tint-strong text-brand-ink' : 'border-[#E3E9F5] bg-white text-[#3A4256] hover:bg-[#F4F7FE]'}`
const amount = (value: number) => value.toLocaleString('pt-MZ', { maximumFractionDigits: 1 })
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))

function isRecord(value: unknown): value is Row {
  return value !== null && typeof value === 'object'
}

function numberValue(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

async function loadPages(endpoint: string): Promise<Row[]> {
  const rows: Row[] = []
  for (let offset = 0; offset < CLIENT_PAGE_SIZE * 20; offset += CLIENT_PAGE_SIZE) {
    const page: unknown = await getClientJson(pagedEndpoint(endpoint, offset), 0)
    if (!Array.isArray(page)) throw new Error('A resposta do servidor não tem o formato esperado.')
    rows.push(...page.filter(isRecord))
    if (page.length < CLIENT_PAGE_SIZE) break
  }
  return rows
}

export default function BatchComparisonPage() {
  const [cohort, setCohort] = useState<Cohort>('layers')
  const [period, setPeriod] = useState(30)
  const [to, setTo] = useState(today)
  const [from, setFrom] = useState(() => addDays(today(), -29))
  const [batches, setBatches] = useState<Batch[]>([])
  const [records, setRecords] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const rangeError = !validDate(from) || !validDate(to) ? 'Indique um intervalo de datas válido.'
    : from > to ? 'A data inicial não pode ser posterior à data final.'
    : to > today() ? 'A data final não pode ser futura.'
      : Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) >= 366 ? 'O período máximo é 366 dias.'
        : ''

  useEffect(() => {
    let cancelled = false
    if (rangeError) {
      setLoading(false)
      setRecords([])
      return () => { cancelled = true }
    }

    async function load() {
      setLoading(true)
      setError('')
      try {
        const [batchRows, productionRows] = await Promise.all([
          loadPages('/api/batches'),
          loadPages(`/api/production?cohort=${cohort}&from=${from}`),
        ])
        if (cancelled) return
        setBatches(batchRows.flatMap((row) => typeof row.id === 'string'
          ? [{ id: row.id, code: String(row.batch_code ?? row.name ?? row.id) }]
          : []))
        setRecords(productionRows.filter((row) => typeof row.record_date === 'string' && String(row.record_date) <= to))
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os dados de produção.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [cohort, from, to, rangeError])

  const comparisons = useMemo(() => {
    const names = new Map(batches.map((batch) => [batch.id, batch.code]))
    const grouped = new Map<string, Comparison>()
    for (const row of records) {
      if (typeof row.batch_id !== 'string') continue
      const current = grouped.get(row.batch_id) ?? {
        id: row.batch_id, records: 0, eggs: 0, broken: 0, feed: 0, water: 0, mortality: 0, latestWeight: null, latestWeightDate: '',
      }
      current.records += 1
      current.eggs += numberValue(row.eggs_produced)
      current.broken += numberValue(row.eggs_broken)
      current.feed += numberValue(row.feed_consumption)
      current.water += numberValue(row.water_consumption)
      current.mortality += numberValue(row.mortality_count)
      if (row.average_weight != null && typeof row.record_date === 'string' && row.record_date >= current.latestWeightDate) {
        current.latestWeight = numberValue(row.average_weight)
        current.latestWeightDate = row.record_date
      }
      grouped.set(row.batch_id, current)
    }
    return [...grouped.values()]
      .map((item) => ({ ...item, code: names.get(item.id) ?? item.id }))
      .sort((a, b) => cohort === 'layers' ? b.eggs - a.eggs : (b.latestWeight ?? 0) - (a.latestWeight ?? 0))
  }, [batches, records, cohort])

  function choosePeriod(days: number) {
    const end = today()
    setPeriod(days)
    setTo(end)
    setFrom(addDays(end, -(days - 1)))
  }

  function updateFrom(value: string) { setPeriod(0); setFrom(value) }
  function updateTo(value: string) { setPeriod(0); setTo(value) }

  return <div className="space-y-6 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-4 rounded-[20px] bg-white p-5 shadow-card sm:p-6">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink"><GitCompareArrows className="h-4 w-4" />Análise comparativa</p>
        <h1 className="mt-1 text-2xl font-bold text-[#272D3B] sm:text-3xl">Comparar lotes</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#6B7488]">Compare os registos do mesmo tipo de produção e período. Os indicadores são somados a partir dos registos reais de cada lote.</p>
      </div>
      <Link href="/modules/analysis" className="inline-flex items-center gap-2 rounded-lg border border-[#D5DDEE] bg-white px-4 py-2.5 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">Voltar às análises<ArrowRight className="h-4 w-4" /></Link>
    </header>

    <section aria-label="Filtros de comparação" className="space-y-4 rounded-xl border border-[#E3E9F5] bg-white p-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={cohort === 'layers'} className={buttonClass(cohort === 'layers')} onClick={() => setCohort('layers')}>Postura e reprodução</button>
        <button type="button" aria-pressed={cohort === 'broilers'} className={buttonClass(cohort === 'broilers')} onClick={() => setCohort('broilers')}>Frangos de corte</button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {[7, 30, 90, 365].map((days) => <button key={days} type="button" aria-pressed={period === days} className={buttonClass(period === days)} onClick={() => choosePeriod(days)}>{days === 365 ? '1 ano' : `${days} dias`}</button>)}
        <label className="space-y-1 text-xs font-medium text-[#6B7488]">De<input type="date" value={from} max={to} onChange={(event) => updateFrom(event.target.value)} className={`block ${inputClass}`} /></label>
        <label className="space-y-1 text-xs font-medium text-[#6B7488]">Até<input type="date" value={to} min={from} max={today()} onChange={(event) => updateTo(event.target.value)} className={`block ${inputClass}`} /></label>
      </div>
      {rangeError && <p role="alert" className="text-sm text-amber-900">{rangeError}</p>}
    </section>

    {error && <p role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
    <section className="overflow-hidden rounded-xl border border-[#E3E9F5] bg-white shadow-sm">
      <div className="border-b border-[#EDF1FB] px-5 py-4"><h2 className="font-bold text-[#3A4256]">{cohort === 'layers' ? 'Lotes de postura e reprodução' : 'Lotes de frangos de corte'}</h2><p className="mt-1 text-sm text-[#6B7488]">{from} — {to} · {loading ? 'a carregar' : `${comparisons.length} lotes com registos`}</p></div>
      {loading ? <p className="p-8 text-center text-sm text-[#6B7488]">A carregar dados de produção…</p>
        : rangeError || error ? null
          : comparisons.length === 0 ? <p className="p-8 text-center text-sm text-[#6B7488]">Não há registos deste tipo de produção no período selecionado.</p>
          : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr><th className="px-4 py-3">Lote</th><th className="px-4 py-3">Registos</th>{cohort === 'layers' && <><th className="px-4 py-3">Ovos recolhidos</th><th className="px-4 py-3">Ovos partidos</th></>}<th className="px-4 py-3">Último peso</th><th className="px-4 py-3">Ração (kg)</th><th className="px-4 py-3">Água (L)</th><th className="px-4 py-3">Mortalidade</th></tr></thead><tbody>{comparisons.map((row) => <tr key={row.id} className="border-t border-[#EDF1FB]"><td className="px-4 py-3 font-semibold text-[#3A4256]">{row.code}</td><td className="px-4 py-3">{amount(row.records)}</td>{cohort === 'layers' && <><td className="px-4 py-3">{amount(row.eggs)}</td><td className="px-4 py-3">{amount(row.broken)}</td></>}<td className="px-4 py-3">{row.latestWeight === null ? '—' : `${amount(row.latestWeight)} g${row.latestWeightDate ? ` · ${row.latestWeightDate}` : ''}`}</td><td className="px-4 py-3">{amount(row.feed)}</td><td className="px-4 py-3">{amount(row.water)}</td><td className="px-4 py-3">{amount(row.mortality)} aves</td></tr>)}</tbody></table></div>}
    </section>
    <div className="flex justify-end"><Link href={cohort === 'layers' ? '/modules/production/layers' : '/modules/production/broilers'} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-ink hover:underline">Abrir registos de produção<ArrowRight className="h-4 w-4" /></Link></div>
  </div>
}
