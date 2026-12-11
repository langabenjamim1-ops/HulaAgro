'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, Droplets, Scale, Skull, ClipboardList } from 'lucide-react'
import { AreaDotChart } from '@/components/charts/area-dot-chart'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type Kind = 'records' | 'mortality' | 'water' | 'weight'
type Row = Record<string, unknown>
type Batch = { id: string; name: string; alive: number | null; active: boolean }
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const shortDate = (value: unknown) => {
  if (typeof value !== 'string' || !value) return '—'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-MZ')
}
const presets = [{ days: 7, label: '7 dias' }, { days: 30, label: '30 dias' }, { days: 90, label: '90 dias' }, { days: 365, label: '1 ano' }]
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const filterButton = (active: boolean) => `rounded-full border px-3 py-1.5 text-sm font-medium ${active ? 'border-transparent bg-brand-tint-strong text-brand-ink' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`
const inputClass = 'h-10 rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm text-[#292F29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
const valueOf = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}
const settings = {
  records: { title: 'Registos diários', description: 'Histórico único de leitura dos registos de Manejo, Produção, Nutrição e Ambiência.', label: 'Atividade das aves', field: 'bird_activity', icon: ClipboardList },
  mortality: { title: 'Mortalidade', description: 'Mortalidade consolidada registada no sistema, por lote e período.', label: 'Aves mortas', field: 'mortality_count', icon: Skull },
  water: { title: 'Consumo de água', description: 'Histórico do consumo de água por lote (registos de Produção e registos antigos de Manejo).', label: 'Consumo de água', field: 'water_consumption_liters', icon: Droplets },
  weight: { title: 'Peso médio', description: 'Histórico de pesagens por lote (registos de Produção e registos antigos de Manejo).', label: 'Peso médio', field: 'average_weight_grams', icon: Scale },
} as const

export function DailyManagementEntry({ kind }: { kind: Kind }) {
  const config = settings[kind]
  const Icon = config.icon
  const [rows, setRows] = useState<Row[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [batchError, setBatchError] = useState('')
  const [batchFilter, setBatchFilter] = useState('')
  const [period, setPeriod] = useState<number | 'custom'>(30)
  const [dateFrom, setDateFrom] = useState(() => addDays(todayISO(), -29))
  const [dateTo, setDateTo] = useState(todayISO())
  const requestId = useRef(0)

  const rangeError = !isValidDate(dateFrom) || !isValidDate(dateTo) ? 'Indique um intervalo de datas válido.'
    : dateFrom > dateTo ? 'A data inicial não pode ser posterior à data final.'
      : dateTo > todayISO() ? 'A data final não pode ser futura.'
        : Math.floor((Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / 86400000) >= 366 ? 'O período máximo é 366 dias.'
          : ''
  const endpoint = useMemo(() => {
    const query = new URLSearchParams({ from: dateFrom, to: dateTo })
    if (batchFilter) query.set('batch_id', batchFilter)
    if (kind === 'records') return `/api/daily-management/records?${query.toString()}`
    if (kind === 'mortality') {
      query.set('type', 'mortality')
      return `/api/losses?${query.toString()}`
    }
    return `/api/daily-management?${query.toString()}`
  }, [dateFrom, dateTo, batchFilter, kind])

  const load = useCallback(async (offset = 0, refresh = false) => {
    const currentRequestId = ++requestId.current
    if (refresh) invalidateClientData(pagedEndpoint(endpoint, offset))
    if (offset === 0) setLoading(true); else setLoadingMore(true)
    setError('')
    try {
      const responseData: unknown = await getClientJson(pagedEndpoint(endpoint, offset))
      if (!Array.isArray(responseData)) throw new Error('A resposta dos registos não tem o formato esperado.')
      const recordData = kind === 'mortality'
        ? (responseData as Row[]).map((row) => ({
          ...row,
          record_date: row.loss_date,
          mortality_count: row.quantity,
          mortality_reason: row.cause,
          notes: row.notes,
          source: 'Mortalidade',
        }))
        : responseData as Row[]
      if (currentRequestId === requestId.current) {
        setRows((current) => offset === 0 ? recordData : [...current, ...recordData])
        setHasMore(recordData.length === CLIENT_PAGE_SIZE)
      }
    } catch (cause) {
      if (currentRequestId === requestId.current) {
        setError(cause instanceof Error ? cause.message : 'Falha ao carregar os registos de manejo.')
        if (offset === 0) { setRows([]); setHasMore(false) }
      }
    } finally {
      if (currentRequestId === requestId.current) { setLoading(false); setLoadingMore(false) }
    }
  }, [endpoint, kind])

  useEffect(() => {
    if (rangeError) {
      setLoading(false)
      setRows([])
      setHasMore(false)
      return
    }
    void load()
    return () => { requestId.current += 1 }
  }, [load, rangeError])

  useEffect(() => {
    let cancelled = false
    async function loadBatches() {
      setBatchError('')
      try {
        const batchData: Row[] = []
        for (let offset = 0; offset < 5_000; offset += 100) {
          const page: unknown = await getClientJson(pagedEndpoint('/api/batches', offset, 100))
          if (!Array.isArray(page)) throw new Error('A resposta dos lotes não tem o formato esperado.')
          batchData.push(...page as Row[])
          if (page.length < 100) break
        }
        if (!cancelled) setBatches(batchData.map((batch) => ({
          id: String(batch.id),
          name: String(batch.batch_code ?? batch.id),
          alive: typeof batch.alive_count === 'number' ? batch.alive_count : null,
          active: batch.status === 'active',
        })))
      } catch (cause) {
        if (!cancelled) setBatchError(cause instanceof Error ? cause.message : 'Falha ao carregar os lotes.')
      }
    }
    void loadBatches()
    return () => { cancelled = true }
  }, [])

  async function loadMore() {
    await load(rows.length)
  }

  const filteredRows = useMemo(() => rows.filter((row) => {
    const date = typeof row.record_date === 'string' ? row.record_date.slice(0, 10) : ''
    return date <= dateTo && (kind === 'records' || row[config.field] != null)
  }), [rows, kind, config.field, dateTo])
  const batchNames = useMemo(() => new Map(batches.map((batch) => [batch.id, batch.name])), [batches])
  const chartRows = useMemo(() => {
    const groups = new Map<string, { sum: number; count: number }>()
    for (const row of filteredRows) {
      const date = typeof row.record_date === 'string' ? row.record_date.slice(0, 10) : ''
      if (!date) continue
      const group = groups.get(date) ?? { sum: 0, count: 0 }
      group.sum += kind === 'records' ? 1 : valueOf(row[config.field])
      group.count += 1
      groups.set(date, group)
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([date, group]) => ({
      date: new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short' }),
      value: kind === 'weight' ? group.sum / group.count : group.sum,
    }))
  }, [filteredRows, kind, config.field])
  const latestWeight = kind === 'weight'
    ? filteredRows.find((row) => row[config.field] != null)
    : null
  const total = kind === 'records' ? filteredRows.length
    : kind === 'weight' ? valueOf(latestWeight?.[config.field])
      : filteredRows.reduce((sum, row) => sum + valueOf(row[config.field]), 0)
  const totalLabel = kind === 'records' ? 'Registos carregados'
    : kind === 'weight' ? 'Último peso médio'
      : `Total · ${config.label}`
  function choosePeriod(days: number) {
    const end = todayISO()
    setPeriod(days)
    setDateTo(end)
    setDateFrom(addDays(end, -(days - 1)))
  }
  function updateDateFrom(value: string) { setPeriod('custom'); setDateFrom(value) }
  function updateDateTo(value: string) { setPeriod('custom'); setDateTo(value) }

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E8E2] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-[#EDF2E8] p-2.5 text-brand-ink"><Icon className="h-5 w-5" /></span>
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-ink">Manejo diário</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-[#292F29]">{config.title}</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#737B72]">{config.description}</p></div>
      </div>
      <Link href="/modules/production" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover">Registar em Produção<ArrowRight className="h-4 w-4" /></Link>
    </section>
    <p role="status" className="rounded-lg border border-[#E5E8E2] bg-[#F8F9F6] p-3 text-sm text-[#34472D]">Esta página é só de consulta. Os registos diários (ovos, ração, água, mortalidade e pesagens) são lançados no módulo <Link href="/modules/production" className="font-semibold underline">Produção</Link>, para existir um único sítio de lançamento.</p>
    {batchError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Não foi possível carregar os lotes: {batchError}</p>}
    <section aria-label="Filtros de manejo diário" className="space-y-3 rounded-xl border border-[#E5E8E2] bg-white p-4">
      <div className="flex flex-wrap gap-2">{presets.map((option) => <button key={option.days} type="button" aria-pressed={period === option.days} className={filterButton(period === option.days)} onClick={() => choosePeriod(option.days)}>{option.label}</button>)}</div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-medium text-[#737B72]">De<input type="date" value={dateFrom} max={dateTo} onChange={(event) => updateDateFrom(event.target.value)} className={inputClass} /></label>
        <label className="space-y-1 text-xs font-medium text-[#737B72]">Até<input type="date" value={dateTo} min={dateFrom} max={todayISO()} onChange={(event) => updateDateTo(event.target.value)} className={inputClass} /></label>
        <label className="min-w-60 flex-1 space-y-1 text-xs font-medium text-[#737B72]">Lote<select value={batchFilter} onChange={(event) => setBatchFilter(event.target.value)} className={`block w-full ${inputClass}`}><option value="">Todos os lotes</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
        <button type="button" disabled={loading || Boolean(rangeError)} onClick={() => void load(0, true)} className="h-10 rounded-lg border border-[#E5E8E2] bg-white px-4 text-sm font-semibold text-[#292F29] disabled:opacity-50">Atualizar</button>
      </div>
      {rangeError && <p role="alert" className="text-sm text-amber-900">{rangeError}</p>}
    </section>
    {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    <section className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">{totalLabel}</p><p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : `${total.toLocaleString('pt-MZ', { maximumFractionDigits: kind === 'weight' ? 2 : 1 })}${kind === 'water' ? ' L' : kind === 'weight' ? ' g' : kind === 'mortality' ? ' aves' : ''}`}</p></div><div className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Registos carregados no período</p><p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : filteredRows.length}</p></div></section>
    <section className="rounded-xl border border-[#E5E8E2] bg-white p-5 shadow-sm"><p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#737B72]">Evolução registada por dia</p>{loading ? <p className="py-12 text-center text-sm text-[#737B72]">A carregar dados…</p> : error ? null : chartRows.length === 0 ? <div className="flex min-h-48 items-center justify-center rounded-lg bg-[#F8F9F6] text-sm text-[#737B72]">Ainda não existem registos reais para apresentar neste período.</div> : <AreaDotChart compact title={config.label} valueLabel={kind === 'records' ? 'Registos' : config.label} unit={kind === 'water' ? ' L' : kind === 'weight' ? ' g' : ''} decimals={kind === 'weight' ? 0 : 1} data={chartRows.map((row) => ({ label: row.date, value: row.value }))} />}</section>
    <section className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-sm">
      <div className="border-b border-[#E5E8E2] px-5 py-4"><h2 className="font-bold text-[#292F29]">Histórico</h2><p className="mt-1 text-xs text-[#737B72]">{dateFrom} — {dateTo}{batchFilter ? ` · ${batchNames.get(batchFilter) ?? ''}` : ' · todos os lotes'}</p></div>
      {loading ? <p className="p-5 text-sm text-[#737B72]">A carregar registos…</p> : error ? null : filteredRows.length === 0
        ? <div className="p-8 text-center"><Activity className="mx-auto h-8 w-8 text-[#737B72]" /><p className="mt-2 text-sm font-medium text-[#34472D]">Sem registos</p><p className="mt-1 text-xs text-[#737B72]">Os dados reais aparecerão aqui depois de serem registados.</p></div>
        : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
          <thead className="bg-[#F8F9F6] text-left text-xs uppercase text-[#737B72]"><tr>
            <th className="px-4 py-3">Data</th><th className="px-4 py-3">Origem</th><th className="px-4 py-3">Lote / galpão</th>
            {kind === 'records' ? <><th className="px-4 py-3">Registo</th><th className="px-4 py-3">Observações</th></> : <><th className="px-4 py-3">{config.label}</th><th className="px-4 py-3">Detalhes</th></>}
          </tr></thead>
          <tbody>{filteredRows.map((row) => {
            const observations = [
              row.bird_activity ? `Atividade: ${String(row.bird_activity)}` : null,
              row.feed_consumption_status ? `Ração: ${String(row.feed_consumption_status)}` : null,
              row.mortality_reason ? `Causa: ${String(row.mortality_reason)}` : null,
              row.notes ? String(row.notes) : null,
            ].filter((value): value is string => Boolean(value))
            return <tr key={String(row.id)} className="border-t border-[#E5E8E2]">
              <td className="px-4 py-3 align-top">{shortDate(row.record_date)}</td>
              <td className="px-4 py-3 align-top"><span className="rounded-full bg-[#F1F3EB] px-2 py-1 text-xs font-medium text-[#53602E]">{String(row.source ?? 'Manejo')}</span></td>
              <td className="px-4 py-3 align-top font-medium">{batchNames.get(String(row.batch_id)) ?? String(row.batch_id ?? row.facility_name ?? '—')}{row.facility_name && row.batch_id ? <span className="block text-xs font-normal text-[#737B72]">{String(row.facility_name)}</span> : null}</td>
              {kind === 'records'
                ? <>
                  <td className="min-w-[320px] px-4 py-3 align-top">{String(row.summary ?? 'Registo diário')}</td>
                  <td className="max-w-sm px-4 py-3 align-top text-[#737B72]">{row.details ? String(row.details) : observations.length ? <ul className="space-y-1">{observations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : '—'}</td>
                </>
                : <>
                  <td className="px-4 py-3 align-top">{String(row[config.field] ?? '—')}{kind === 'water' ? ' L' : kind === 'weight' ? ' g' : ''}</td>
                  <td className="max-w-md px-4 py-3 align-top text-[#737B72]">{String(row.notes ?? row.mortality_reason ?? row.water_quality_status ?? row.feed_consumption_status ?? row.bird_activity ?? '—')}</td>
                </>}
            </tr>
          })}</tbody>
        </table></div>}
    </section>
    {hasMore && <div className="flex justify-center"><button onClick={() => void loadMore()} disabled={loadingMore} className="rounded-lg border border-[#E5E8E2] bg-white px-5 py-2.5 text-sm font-semibold text-[#737B72] shadow-sm hover:bg-[#EDF2E8] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar registos anteriores'}</button></div>}
  </div>
}
