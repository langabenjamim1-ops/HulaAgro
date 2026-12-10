'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Wheat } from 'lucide-react'
import { CLIENT_PAGE_SIZE, getClientJson, pagedEndpoint } from '@/lib/client-data'

type Row = Record<string, unknown>
type Comparison = { feed: string; phase: string; records: number; actual: number; actualWithTheory: number; theoretical: number; theoreticalRecords: number }

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const inputClass = 'h-10 rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm text-[#292F29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const buttonClass = (active: boolean) => `rounded-full border px-3.5 py-1.5 text-sm font-medium ${active ? 'border-transparent bg-brand-tint-strong text-brand-ink' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`
const amount = (value: number) => value.toLocaleString('pt-MZ', { maximumFractionDigits: 1 })
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))

function isRecord(value: unknown): value is Row {
  return value !== null && typeof value === 'object'
}

function numberValue(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

async function loadNutritionPages(from: string): Promise<Row[]> {
  const rows: Row[] = []
  for (let offset = 0; offset < CLIENT_PAGE_SIZE * 20; offset += CLIENT_PAGE_SIZE) {
    const page: unknown = await getClientJson(pagedEndpoint(`/api/nutrition?from=${encodeURIComponent(from)}`, offset), 0)
    if (!Array.isArray(page)) throw new Error('A resposta do servidor não tem o formato esperado.')
    rows.push(...page.filter(isRecord))
    if (page.length < CLIENT_PAGE_SIZE) break
  }
  return rows
}

export default function FeedComparisonPage() {
  const [period, setPeriod] = useState(30)
  const [to, setTo] = useState(today)
  const [from, setFrom] = useState(() => addDays(today(), -29))
  const [rows, setRows] = useState<Row[]>([])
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
      setRows([])
      return () => { cancelled = true }
    }

    async function load() {
      setLoading(true)
      setError('')
      try {
        const result = await loadNutritionPages(from)
        if (!cancelled) setRows(result.filter((row) => typeof row.record_date === 'string' && String(row.record_date) <= to))
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os registos de nutrição.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [from, to, rangeError])

  const comparisons = useMemo(() => {
    const groups = new Map<string, Comparison>()
    for (const row of rows) {
      const feed = String(row.feed_type ?? 'Sem tipo de ração')
      const phase = String(row.nutrition_phase ?? 'Sem fase')
      const key = `${feed}\u0000${phase}`
      const current = groups.get(key) ?? { feed, phase, records: 0, actual: 0, actualWithTheory: 0, theoretical: 0, theoreticalRecords: 0 }
      current.records += 1
      current.actual += numberValue(row.consumption_kg)
      if (row.theoretical_consumption_kg != null && Number.isFinite(Number(row.theoretical_consumption_kg))) {
        current.actualWithTheory += numberValue(row.consumption_kg)
        current.theoretical += Number(row.theoretical_consumption_kg)
        current.theoreticalRecords += 1
      }
      groups.set(key, current)
    }
    return [...groups.values()].sort((a, b) => a.feed.localeCompare(b.feed) || a.phase.localeCompare(b.phase))
  }, [rows])

  const totalActual = comparisons.reduce((sum, item) => sum + item.actual, 0)
  const totalTheoretical = comparisons.reduce((sum, item) => sum + item.theoretical, 0)
  const hasTheoretical = comparisons.some((item) => item.theoreticalRecords > 0)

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
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink"><Wheat className="h-4 w-4" />Análise comparativa</p>
        <h1 className="mt-1 text-2xl font-bold text-[#292F29] sm:text-3xl">Comparar rações</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#737B72]">Compare o consumo real com o teórico por tipo de ração e fase. Para consultar ou gerir os registos, use Nutrição → Consumo.</p>
      </div>
      <Link href="/modules/nutrition/consumption" className="inline-flex items-center gap-2 rounded-lg border border-[#E5E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8]">Abrir consumo<ArrowRight className="h-4 w-4" /></Link>
    </header>

    <section aria-label="Período da comparação" className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E5E8E2] bg-white p-4">
      {[7, 30, 90, 365].map((days) => <button key={days} type="button" aria-pressed={period === days} className={buttonClass(period === days)} onClick={() => choosePeriod(days)}>{days === 365 ? '1 ano' : `${days} dias`}</button>)}
      <label className="space-y-1 text-xs font-medium text-[#737B72]">De<input type="date" value={from} max={to} onChange={(event) => updateFrom(event.target.value)} className={`block ${inputClass}`} /></label>
      <label className="space-y-1 text-xs font-medium text-[#737B72]">Até<input type="date" value={to} min={from} max={today()} onChange={(event) => updateTo(event.target.value)} className={`block ${inputClass}`} /></label>
      {rangeError && <p role="alert" className="w-full text-sm text-amber-900">{rangeError}</p>}
    </section>

    <section className="grid gap-4 sm:grid-cols-3">
      <article className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Tipos e fases comparados</p><p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : comparisons.length}</p></article>
      <article className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Consumo real</p><p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : `${amount(totalActual)} kg`}</p></article>
      <article className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Consumo teórico</p><p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : hasTheoretical ? `${amount(totalTheoretical)} kg` : 'Sem dados teóricos'}</p></article>
    </section>

    <section className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-sm">
      <div className="border-b border-[#E5E8E2] px-5 py-4"><h2 className="font-bold text-[#292F29]">Consumo por ração e fase</h2><p className="mt-1 text-sm text-[#737B72]">{from} — {to}</p></div>
      {error && <p role="alert" className="m-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
      {loading ? <p className="p-8 text-center text-sm text-[#737B72]">A carregar registos de nutrição…</p>
        : rangeError || error ? null
          : comparisons.length === 0 ? <p className="p-8 text-center text-sm text-[#737B72]">Não há registos de consumo no período selecionado.</p>
          : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-[#F8F9F6] text-left text-xs uppercase tracking-wide text-[#737B72]"><tr><th className="px-4 py-3">Ração</th><th className="px-4 py-3">Fase</th><th className="px-4 py-3">Registos</th><th className="px-4 py-3">Real (kg)</th><th className="px-4 py-3">Teórico (kg)</th><th className="px-4 py-3">Diferença</th></tr></thead><tbody>{comparisons.map((row) => { const hasTheory = row.theoreticalRecords > 0; const diff = row.actualWithTheory - row.theoretical; const percent = row.theoretical > 0 ? diff / row.theoretical * 100 : null; return <tr key={`${row.feed}-${row.phase}`} className="border-t border-[#E5E8E2]"><td className="px-4 py-3 font-semibold text-[#292F29]">{row.feed}</td><td className="px-4 py-3">{row.phase}</td><td className="px-4 py-3">{amount(row.records)}</td><td className="px-4 py-3">{amount(row.actual)}</td><td className="px-4 py-3">{hasTheory ? amount(row.theoretical) : '—'}</td><td className="px-4 py-3">{!hasTheory ? '—' : `${diff > 0 ? '+' : ''}${amount(diff)} kg${percent === null ? '' : ` · ${percent > 0 ? '+' : ''}${amount(percent)}%`}`}</td></tr> })}</tbody></table></div>}
    </section>
  </div>
}
