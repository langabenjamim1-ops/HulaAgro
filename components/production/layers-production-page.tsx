'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, CalendarCheck, Egg, LayoutDashboard, LoaderCircle, Pencil, Plus, RefreshCw, Scale, Trash2, X } from 'lucide-react'
import { TimelineChart } from '@/components/charts/timeline-chart'
import LayersAnalysisPanel from '@/components/dashboard/layers-analysis-panel'
import { ChartCard } from '@/components/dashboard/dash-ui'
import { BroilerInsights, longDate, number, shortDate } from '@/components/production/broilers-kit'
import {
  LAYERS_ENDPOINT, LayerBatchTable, LayerCurveCard, LayerKpis, useLayersAnalysis, type LayerBatchRow,
} from '@/components/production/layers-kit'
import { LOSS_CAUSES } from '@/lib/batches/labels'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

const PRESETS = [{ key: '7', label: '7 dias' }, { key: '30', label: '30 dias' }, { key: '90', label: '90 dias' }, { key: '365', label: '1 ano' }]
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDaysIso = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days); return isoLocal(d) }
const today = () => isoLocal(new Date())
const inputCls = 'h-10 w-full rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm text-[#272D3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const labelCls = 'space-y-1 text-sm font-medium text-[#3A4256]'
const card = 'rounded-[20px] bg-white p-5 shadow-card'
const chip = (active: boolean) => `inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${active ? 'border-transparent bg-brand-tint-strong text-brand-ink' : 'border-[#E3E9F5] bg-white text-[#3A4256] hover:bg-[#F4F7FE]'}`
const navLink = 'rounded-full border border-[#E3E9F5] bg-white px-3.5 py-1.5 text-sm font-medium text-[#3A4256] hover:bg-[#F4F7FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

async function readJson(response: Response) { return response.json().catch(() => ({})) as Promise<Record<string, unknown>> }

/** Depois de escrever dados, o painel e as outras páginas têm de ler valores novos. */
function invalidateEverything() {
  for (const prefix of ['/api/production', '/api/batches', '/api/dashboard']) invalidateClientData(prefix)
}

// ───────────────────────── Registo (diário + pesagem) ─────────────────────────
type EntryProps = { batches: LayerBatchRow[]; initialBatch: string; onSaved: () => void; onClose: () => void }

function EntryForm({ batches, initialBatch, onSaved, onClose }: EntryProps) {
  const [batchId, setBatchId] = useState(initialBatch && batches.some((b) => b.id === initialBatch) ? initialBatch : batches[0]?.id ?? '')
  const [mode, setMode] = useState<'daily' | 'weighing'>('daily')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [daily, setDaily] = useState({ record_date: today(), eggs_produced: '', eggs_broken: '', feed_consumption: '', water_consumption: '', mortality_count: '', mortality_reason: '', notes: '' })
  const [weighing, setWeighing] = useState({ record_date: today(), average_weight: '', sample_size: '', notes: '' })
  const batch = batches.find((b) => b.id === batchId) ?? null

  if (!batches.length) return <section className={card}><p className="text-sm text-[#6B7488]">Não há lotes de poedeiras ativos. <Link href="/modules/batches/create" className="font-semibold text-brand-ink underline">Criar lote</Link></p></section>

  const eggs = daily.eggs_produced === '' ? null : Number(daily.eggs_produced)
  const dayRate = batch && eggs !== null && Number.isFinite(eggs) && batch.alive > 0 ? (eggs / batch.alive) * 100 : null
  const dayBroken = eggs && eggs > 0 && daily.eggs_broken !== '' ? (Number(daily.eggs_broken) / eggs) * 100 : null

  async function submit() {
    setError(''); setNotice('')
    if (!batchId || !batch) { setError('Escolha o lote.'); return }
    if (mode === 'daily') {
      if (daily.eggs_produced === '') { setError('Indique os ovos recolhidos (use 0 se não houve postura).'); return }
      const broken = Number(daily.eggs_broken || 0), dead = Number(daily.mortality_count || 0)
      if (broken > Number(daily.eggs_produced)) { setError('Os ovos partidos não podem ser mais do que os ovos recolhidos.'); return }
      if (Number(daily.eggs_produced) > batch.alive) { setError(`Ovos recolhidos a mais para ${number(batch.alive)} aves vivas. Confirme os ovos ou registe as baixas do lote.`); return }
      if (dead > batch.alive) { setError(`Só existem ${number(batch.alive)} aves vivas neste lote.`); return }
    }
    if (mode === 'weighing' && !weighing.average_weight) { setError('Indique o peso médio em gramas.'); return }
    setSaving(true)
    try {
      const payload = mode === 'daily' ? daily : weighing
      const response = await fetch('/api/production', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, record_kind: mode, batch_id: batchId }) })
      const data = await readJson(response)
      if (!response.ok) throw new Error(String(data.error || 'Não foi possível guardar o registo.'))
      invalidateEverything()
      if (mode === 'daily') setDaily((current) => ({ ...current, eggs_produced: '', eggs_broken: '', feed_consumption: '', water_consumption: '', mortality_count: '', mortality_reason: '', notes: '' }))
      else setWeighing((current) => ({ ...current, average_weight: '', sample_size: '', notes: '' }))
      setNotice(mode === 'daily' ? 'Registo de postura guardado.' : 'Pesagem guardada.')
      onSaved()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao guardar o registo.') } finally { setSaving(false) }
  }

  return <section className={card} aria-label="Novo registo">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="font-bold text-[#272D3B]">Novo registo</h2><p className="mt-1 text-sm text-[#6B7488]">Escolha o lote e registe a postura do dia ou uma pesagem. Os indicadores e a análise atualizam logo a seguir.</p></div>
      <button type="button" onClick={onClose} aria-label="Fechar registo" className="rounded-lg p-2 text-[#6B7488] hover:bg-[#F4F7FE]"><X className="h-4 w-4" /></button>
    </div>
    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <label className={labelCls}>Lote
        <select value={batchId} onChange={(event) => setBatchId(event.target.value)} className={inputCls}>{batches.map((b) => <option key={b.id} value={b.id}>{b.code} · {number(b.alive)} aves vivas</option>)}</select>
      </label>
      {batch && <p className="self-end rounded-lg bg-[#F4F7FE] px-3 py-2.5 text-xs text-[#6B7488] sm:col-span-1 xl:col-span-2">
        {batch.age_days !== null ? `${number(batch.age_days / 7, 1)} semanas de idade` : 'Sem data de nascimento'}
        {' · '}{batch.rate_7d !== null ? `postura dos últimos 7 dias ${number(batch.rate_7d, 1)}%${batch.target_rate !== null ? ` (padrão ${number(batch.target_rate, 1)}%)` : ''}` : 'ainda sem postura recente'}
        {batch.last_record ? ` · último registo ${shortDate(batch.last_record)}` : ''}
      </p>}
    </div>
    <div className="mt-4 flex gap-2" role="tablist" aria-label="Tipo de registo">
      <button role="tab" type="button" aria-selected={mode === 'daily'} onClick={() => setMode('daily')} className={chip(mode === 'daily')}><Egg className="mr-1.5 h-4 w-4" aria-hidden="true" />Postura do dia</button>
      <button role="tab" type="button" aria-selected={mode === 'weighing'} onClick={() => setMode('weighing')} className={chip(mode === 'weighing')}><Scale className="mr-1.5 h-4 w-4" aria-hidden="true" />Pesagem</button>
    </div>
    {mode === 'daily'
      ? <>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className={labelCls}>Data<input type="date" max={today()} value={daily.record_date} onChange={(e) => setDaily({ ...daily, record_date: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Ovos recolhidos<input type="number" min={0} step={1} value={daily.eggs_produced} onChange={(e) => setDaily({ ...daily, eggs_produced: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Ovos partidos<input type="number" min={0} step={1} value={daily.eggs_broken} onChange={(e) => setDaily({ ...daily, eggs_broken: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Ração consumida (kg)<input type="number" min={0} step="any" value={daily.feed_consumption} onChange={(e) => setDaily({ ...daily, feed_consumption: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Água consumida (litros)<input type="number" min={0} step="any" value={daily.water_consumption} onChange={(e) => setDaily({ ...daily, water_consumption: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Aves mortas<input type="number" min={0} step={1} value={daily.mortality_count} onChange={(e) => setDaily({ ...daily, mortality_count: e.target.value })} className={inputCls} /></label>
          <label className={labelCls}>Causa presumida
            <select value={daily.mortality_reason} onChange={(e) => setDaily({ ...daily, mortality_reason: e.target.value })} className={inputCls}><option value="">—</option>{LOSS_CAUSES.map((cause) => <option key={cause} value={cause}>{cause}</option>)}</select>
          </label>
          <label className={labelCls}>Observações<input type="text" value={daily.notes} onChange={(e) => setDaily({ ...daily, notes: e.target.value })} className={inputCls} /></label>
        </div>
        {dayRate !== null && <p className="mt-3 rounded-lg bg-[#F4F7FE] px-3 py-2.5 text-xs text-[#6B7488]" aria-live="polite">
          Postura deste dia: <strong className="text-[#272D3B]">{number(dayRate, 1)}%</strong>
          {batch?.target_rate !== null && batch?.target_rate !== undefined ? ` (padrão da linhagem ${number(batch.target_rate, 1)}%)` : ''}
          {dayBroken !== null && Number.isFinite(dayBroken) ? ` · ${number(dayBroken, 1)}% de ovos partidos` : ''}
        </p>}
      </>
      : <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className={labelCls}>Data<input type="date" max={today()} value={weighing.record_date} onChange={(e) => setWeighing({ ...weighing, record_date: e.target.value })} className={inputCls} /></label>
        <label className={labelCls}>Peso médio (g)<input type="number" min={1} step="any" value={weighing.average_weight} onChange={(e) => setWeighing({ ...weighing, average_weight: e.target.value })} className={inputCls} /></label>
        <label className={labelCls}>Aves pesadas<input type="number" min={1} step={1} value={weighing.sample_size} onChange={(e) => setWeighing({ ...weighing, sample_size: e.target.value })} className={inputCls} /></label>
        <label className={`${labelCls} sm:col-span-2 xl:col-span-3`}>Observações<input type="text" value={weighing.notes} onChange={(e) => setWeighing({ ...weighing, notes: e.target.value })} className={inputCls} /></label>
      </div>}
    {error && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    <div className="mt-4 flex justify-end">
      <button type="button" disabled={saving} onClick={() => void submit()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}{mode === 'daily' ? 'Guardar postura do dia' : 'Guardar pesagem'}</button>
    </div>
  </section>
}

// ───────────────────────── Encerrar lote ─────────────────────────
function CloseBatch({ row, onDone, onCancel }: { row: LayerBatchRow; onDone: () => void; onCancel: () => void }) {
  const [date, setDate] = useState(today())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    setSaving(true); setError('')
    try {
      const response = await fetch(`/api/batches/${row.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'finished', end_date: date }) })
      const data = await readJson(response)
      if (!response.ok) throw new Error(String(data.error || 'Não foi possível encerrar o lote.'))
      invalidateEverything()
      onDone()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao encerrar o lote.') } finally { setSaving(false) }
  }
  return <section className="rounded-[20px] border border-[#F2DDBF] bg-[#FFFAF2] p-5" role="alertdialog" aria-label={`Encerrar o lote ${row.code}`}>
    <h2 className="flex items-center gap-2 font-bold text-[#272D3B]"><CalendarCheck className="h-4 w-4 text-[#B85F0A]" aria-hidden="true" />Encerrar o lote {row.code}</h2>
    <p className="mt-1 text-sm text-[#6B7488]">Use no fim do ciclo de postura, quando as aves forem vendidas ou descartadas. O lote passa a «Terminado», deixa de aceitar registos e deixa de entrar na previsão; a produção e os custos já registados ficam guardados para consulta.</p>
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className={labelCls}>Data de término<input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} w-44`} /></label>
      <button type="button" disabled={saving || !date} onClick={() => void confirm()} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'A encerrar…' : 'Encerrar lote'}</button>
      <button type="button" onClick={onCancel} className="h-10 rounded-lg border border-[#D5DDEE] bg-white px-5 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">Cancelar</button>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-[#C0383F]">{error}</p>}
  </section>
}

// ───────────────────────── Registos (lista com editar e apagar) ─────────────────────────
type Rec = {
  id: string; batch_id: string; record_date: string; record_kind: string | null
  eggs_produced: number | null; eggs_broken: number | null
  feed_consumption: number | null; water_consumption: number | null; mortality_count: number | null
  average_weight: number | null; sample_size: number | null; notes: string | null
}
const isWeighing = (row: Rec) => row.record_kind === 'weighing' || (row.record_kind === null && row.average_weight !== null)
const cell = (value: number | null, unit = '') => (value === null || value === undefined ? '—' : `${number(Number(value), 2).replace(/,00$/, '')}${unit}`)

function Records({ batchId, from, codes, activeIds, refresh, onChanged }: { batchId: string; from: string; codes: Record<string, string>; activeIds: Set<string>; refresh: number; onChanged: () => void }) {
  const [tab, setTab] = useState<'daily' | 'weighing'>('daily')
  const [rows, setRows] = useState<Rec[]>([])
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [edit, setEdit] = useState({ eggs: '', broken: '', feed: '', water: '', weight: '', sample: '', notes: '' })
  const [saving, setSaving] = useState(false)

  const endpoint = useMemo(() => `/api/production?cohort=layers&from=${from}${batchId ? `&batch_id=${batchId}` : ''}`, [from, batchId])
  const load = useCallback(async (offset = 0) => {
    if (offset === 0) setLoading(true); else setLoadingMore(true)
    setError('')
    try {
      const data: unknown = await getClientJson(pagedEndpoint(endpoint, offset), 0)
      if (!Array.isArray(data)) throw new Error('A resposta do servidor não tem o formato esperado.')
      const list = data as Rec[]
      setRows((current) => (offset === 0 ? list : [...current, ...list]))
      setMore(list.length === CLIENT_PAGE_SIZE)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao carregar os registos.') } finally { setLoading(false); setLoadingMore(false) }
  }, [endpoint])
  useEffect(() => { void load() }, [load, refresh])

  const shown = rows.filter((row) => (tab === 'weighing' ? isWeighing(row) : !isWeighing(row)))

  async function remove(id: string) {
    if (!window.confirm('Apagar este registo? Se tiver mortalidade, essas aves voltam a contar como vivas. Esta ação não pode ser desfeita.')) return
    setError('')
    try {
      const response = await fetch(`/api/production/${id}`, { method: 'DELETE' })
      const data = await readJson(response)
      if (!response.ok) throw new Error(String(data.error || 'Não foi possível apagar o registo.'))
      invalidateEverything(); onChanged()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao apagar o registo.') }
  }
  const text = (value: number | null) => (value === null ? '' : String(value))
  function startEdit(row: Rec) {
    setEditId(row.id)
    setEdit({ eggs: text(row.eggs_produced), broken: text(row.eggs_broken), feed: text(row.feed_consumption), water: text(row.water_consumption), weight: text(row.average_weight), sample: text(row.sample_size), notes: row.notes ?? '' })
  }
  async function saveEdit(row: Rec) {
    setSaving(true); setError('')
    try {
      const body = isWeighing(row)
        ? { average_weight: edit.weight, sample_size: edit.sample, notes: edit.notes }
        : { eggs_produced: edit.eggs, eggs_broken: edit.broken, feed_consumption: edit.feed, water_consumption: edit.water, notes: edit.notes }
      const response = await fetch(`/api/production/${row.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await readJson(response)
      if (!response.ok) throw new Error(String(data.error || 'Não foi possível guardar a correção.'))
      invalidateEverything(); setEditId(null); onChanged()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao guardar a correção.') } finally { setSaving(false) }
  }

  const th = 'whitespace-nowrap px-4 py-3 text-left'
  const small = 'h-8 w-24 rounded-md border border-[#D5DDEE] bg-white px-2 text-sm'
  return <section id="registos" className="scroll-mt-24 overflow-hidden rounded-[20px] bg-white shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF1FB] px-5 py-4">
      <h2 className="flex items-center gap-2 font-bold text-[#272D3B]"><Activity className="h-4 w-4 text-brand-ink" aria-hidden="true" />Registos {batchId ? `do lote ${codes[batchId] ?? ''}` : 'de todos os lotes'}</h2>
      <div className="flex gap-2" role="tablist" aria-label="Tipo de registo">
        <button role="tab" type="button" aria-selected={tab === 'daily'} onClick={() => setTab('daily')} className={chip(tab === 'daily')}>Postura diária</button>
        <button role="tab" type="button" aria-selected={tab === 'weighing'} onClick={() => setTab('weighing')} className={chip(tab === 'weighing')}>Pesagens</button>
      </div>
    </div>
    {error && <p role="alert" className="m-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    {loading ? <p className="p-8 text-center text-sm text-[#6B7488]">A carregar registos…</p>
      : shown.length === 0 ? <div className="p-10 text-center"><Egg className="mx-auto h-8 w-8 text-[#9AA4BA]" aria-hidden="true" /><p className="mt-3 text-sm font-semibold text-brand-ink">Sem dados para apresentar</p><p className="mt-1 text-sm text-[#6B7488]">{tab === 'daily' ? 'Ainda não existem registos de postura neste período.' : 'Ainda não existem pesagens neste período.'}</p></div>
        : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-[#F4F7FE] text-xs uppercase tracking-wide text-[#6B7488]"><tr><th className={th}>Data</th><th className={th}>Lote</th>{tab === 'daily' ? <><th className={th}>Ovos</th><th className={th}>Partidos</th><th className={th}>Ração</th><th className={th}>Água</th><th className={th}>Mortes</th></> : <><th className={th}>Peso médio</th><th className={th}>Aves pesadas</th></>}<th className={th}>Observações</th><th className={th}><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>{shown.map((row) => {
            const editing = editId === row.id
            const canChange = activeIds.has(row.batch_id)
            const brokenPct = row.eggs_produced && row.eggs_broken !== null ? (row.eggs_broken / row.eggs_produced) * 100 : null
            return <tr key={row.id} className="border-t border-[#EDF1FB] hover:bg-[#F4F7FE]">
              <td className="whitespace-nowrap px-4 py-3 text-[#3A4256]">{longDate(row.record_date)}</td>
              <td className="px-4 py-3 font-medium text-[#272D3B]">{codes[row.batch_id] ?? '—'}</td>
              {tab === 'daily'
                ? <><td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Ovos recolhidos" type="number" min={0} step={1} value={edit.eggs} onChange={(e) => setEdit({ ...edit, eggs: e.target.value })} className={small} /> : cell(row.eggs_produced)}</td>
                  <td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Ovos partidos" type="number" min={0} step={1} value={edit.broken} onChange={(e) => setEdit({ ...edit, broken: e.target.value })} className={small} /> : <>{cell(row.eggs_broken)}{brokenPct !== null && row.eggs_broken ? <span className="ml-1 text-xs text-[#9AA4BA]">({number(brokenPct, 1)}%)</span> : null}</>}</td>
                  <td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Ração (kg)" type="number" min={0} step="any" value={edit.feed} onChange={(e) => setEdit({ ...edit, feed: e.target.value })} className={small} /> : cell(row.feed_consumption, ' kg')}</td>
                  <td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Água (litros)" type="number" min={0} step="any" value={edit.water} onChange={(e) => setEdit({ ...edit, water: e.target.value })} className={small} /> : cell(row.water_consumption, ' L')}</td>
                  <td className="px-4 py-3 tabular-nums">{cell(row.mortality_count)}</td></>
                : <><td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Peso médio (g)" type="number" min={1} step="any" value={edit.weight} onChange={(e) => setEdit({ ...edit, weight: e.target.value })} className={small} /> : cell(row.average_weight, ' g')}</td>
                  <td className="px-4 py-3 tabular-nums">{editing ? <input aria-label="Aves pesadas" type="number" min={1} step={1} value={edit.sample} onChange={(e) => setEdit({ ...edit, sample: e.target.value })} className={small} /> : cell(row.sample_size)}</td></>}
              <td className="max-w-xs px-4 py-3 text-[#6B7488]">{editing ? <input aria-label="Observações" type="text" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="h-8 w-full min-w-40 rounded-md border border-[#D5DDEE] bg-white px-2 text-sm" /> : row.notes || '—'}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                {editing ? <><button type="button" disabled={saving} onClick={() => void saveEdit(row)} className="mr-2 text-xs font-semibold text-brand-ink hover:underline disabled:opacity-60">{saving ? 'A guardar…' : 'Guardar'}</button><button type="button" onClick={() => setEditId(null)} className="text-xs font-semibold text-[#6B7488] hover:underline">Cancelar</button></>
                  : canChange && <><button type="button" aria-label="Corrigir registo" onClick={() => startEdit(row)} className="mr-3 text-[#9AA4BA] hover:text-brand-ink"><Pencil className="h-4 w-4" /></button><button type="button" aria-label="Apagar registo" onClick={() => void remove(row.id)} className="text-[#9AA4BA] hover:text-red-600"><Trash2 className="h-4 w-4" /></button></>}
              </td>
            </tr>
          })}</tbody>
        </table></div>}
    {more && <div className="flex justify-center border-t border-[#EDF1FB] p-4"><button type="button" disabled={loadingMore} onClick={() => void load(rows.length)} className="rounded-lg border border-[#E3E9F5] bg-white px-5 py-2.5 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar mais registos'}</button></div>}
  </section>
}

// ───────────────────────── Página ─────────────────────────
export function LayersProductionPage() {
  const [preset, setPreset] = useState('30')
  const [batch, setBatch] = useState('')
  const [finished, setFinished] = useState(false)
  const [entryOpen, setEntryOpen] = useState(false)
  const [entryBatch, setEntryBatch] = useState('')
  const [closing, setClosing] = useState<LayerBatchRow | null>(null)
  const [refresh, setRefresh] = useState(0)

  const to = today()
  const from = addDaysIso(to, -(Number(preset) - 1))
  // Mesmo pedido que o painel faz por omissão: partilham a mesma resposta.
  const url = useMemo(() => {
    const query = new URLSearchParams({ from, to, horizon: '14' })
    if (batch) query.set('batch', batch)
    return `${LAYERS_ENDPOINT}?${query.toString()}`
  }, [from, to, batch])
  const { data, loading, error, reload } = useLayersAnalysis(url)

  const changed = useCallback(() => { setRefresh((value) => value + 1); reload() }, [reload])
  const codes = useMemo(() => Object.fromEntries((data?.batch_options ?? []).map((option) => [option.id, option.code])), [data])
  const activeIds = useMemo(() => new Set((data?.batch_options ?? []).filter((option) => option.status === 'active').map((option) => option.id)), [data])
  const activeRows = useMemo(() => (data?.batches ?? []).filter((row) => row.status === 'active'), [data])
  const tableRows = useMemo(() => (data?.batches ?? []).filter((row) => finished || row.status === 'active' || row.id === batch), [data, finished, batch])
  const selectedRow = data?.batches.find((row) => row.id === batch) ?? null

  const series = useMemo(() => {
    const dates = data?.series.dates ?? []
    const pick = (values: (number | null)[] | undefined) => dates.map((date, i) => ({ date, value: values?.[i] || null }))
    return { eggs: pick(data?.series.eggs), rate: pick(data?.series.rate), broken: pick(data?.series.broken), deaths: pick(data?.series.deaths), feed: pick(data?.series.feed_kg), water: pick(data?.series.water_l) }
  }, [data])
  const rangeText = data ? `${shortDate(data.range.from)} a ${shortDate(data.range.to)}` : ''
  const noLayers = data !== null && data.batches.length === 0 && data.batch_options.length === 0

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 rounded-[20px] bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-white/10 p-3"><Activity className="h-5 w-5" aria-hidden="true" /></span>
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D5DDEE]">Gestão integrada</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Produção de poedeiras</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#E3E9F5]">Registos diários de ovos, ração, água e mortalidade de todos os lotes de postura, com a análise de produção, custos e previsão.</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={reload} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/25 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />Atualizar</button>
        <button type="button" onClick={() => { setEntryBatch(batch); setEntryOpen((value) => !value) }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-brand-ink hover:bg-brand-tint">{entryOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}{entryOpen ? 'Fechar registo' : 'Novo registo'}</button>
      </div>
    </section>

    {error && <p role="alert" className="rounded-xl border border-[#F2DDBF] bg-[#FFFAF2] px-5 py-4 text-sm text-[#7A4A0A]">{error}</p>}
    {entryOpen && data && <EntryForm key={entryBatch} batches={activeRows} initialBatch={entryBatch} onSaved={changed} onClose={() => setEntryOpen(false)} />}
    {closing && <CloseBatch row={closing} onCancel={() => setClosing(null)} onDone={() => { setClosing(null); if (batch === closing.id) setBatch(''); changed() }} />}

    <section className="flex flex-wrap items-center gap-x-4 gap-y-3" aria-label="Filtros">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">{PRESETS.map((item) => <button key={item.key} type="button" aria-pressed={preset === item.key} onClick={() => setPreset(item.key)} className={chip(preset === item.key)}>{item.label}</button>)}</div>
      <label className="flex items-center gap-2 text-sm font-medium text-[#3A4256]">Lote
        <select value={batch} onChange={(event) => setBatch(event.target.value)} className="h-9 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm"><option value="">Todos os lotes ativos</option>{(data?.batch_options ?? []).filter((option) => finished || option.status === 'active' || option.id === batch).map((option) => <option key={option.id} value={option.id}>{option.code}{option.status !== 'active' ? ' (terminado)' : ''}</option>)}</select>
      </label>
      <label className="flex items-center gap-2 text-sm text-[#3A4256]"><input type="checkbox" checked={finished} onChange={(event) => setFinished(event.target.checked)} className="h-4 w-4 rounded border-[#D5DDEE]" />Mostrar lotes terminados</label>
      <Link href="/dashboard#postura" className="ml-auto inline-flex items-center gap-2 text-sm font-semibold text-brand-ink hover:underline"><LayoutDashboard className="h-4 w-4" aria-hidden="true" />Ver no painel</Link>
    </section>

    <nav className="flex flex-wrap gap-2" aria-label="Secções da página">
      <a href="#lotes" className={navLink}>Lotes</a><a href="#graficos" className={navLink}>Gráficos</a><a href="#economia" className={navLink}>Custos, equilíbrio e previsão</a><a href="#registos" className={navLink}>Registos</a>
    </nav>

    {noLayers ? <div className="rounded-2xl border border-dashed border-[#D9DEDC] bg-white px-5 py-10 text-center"><p className="font-semibold text-[#3A4256]">Ainda não há lotes de poedeiras</p><p className="mt-1 text-sm text-[#6B7488]">Crie um lote de postura e registe a produção diária para ver a análise. <Link href="/modules/batches/create" className="font-semibold text-brand-ink underline">Criar lote</Link></p></div> : <>
      {data && <BroilerInsights insights={data.insights} limit={6} />}
      <LayerKpis data={data} loading={loading} />

      <section id="lotes" aria-label="Lotes de poedeiras" className="scroll-mt-24 space-y-3">
        <div className="flex items-end justify-between gap-3"><h2 className="font-bold text-[#272D3B]">Lotes de poedeiras</h2>{selectedRow && <button type="button" onClick={() => setBatch('')} className="text-xs font-semibold text-brand-ink hover:underline">Ver todos os lotes</button>}</div>
        {data ? <LayerBatchTable rows={tableRows} selected={batch || null} onSelect={(id) => setBatch(id ?? '')}
          actions={(row) => row.status === 'active' ? <span className="inline-flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => { setEntryBatch(row.id); setEntryOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="text-brand-ink hover:underline">Registar</button>
            <button type="button" onClick={() => setClosing(row)} className="text-[#6B7488] hover:text-[#C0383F] hover:underline">Encerrar</button>
          </span> : <Link href={`/modules/batches/${row.id}/registos`} className="text-xs font-semibold text-brand-ink hover:underline">Ver</Link>} />
          : <p className="rounded-xl bg-white px-5 py-8 text-center text-sm text-[#6B7488] shadow-card">A carregar lotes…</p>}
      </section>

      <section id="graficos" className="grid scroll-mt-24 gap-4 xl:grid-cols-2" aria-label="Gráficos">
        <ChartCard className="xl:col-span-2"><TimelineChart title="Ovos por dia" subtitle={`Ovos recolhidos · ${rangeText}`} data={series.eggs} unit=" ovos" valueLabel="Ovos" decimals={0} empty="Ainda não há ovos registados neste período." color="#1E9E7E" /></ChartCard>
        <ChartCard><TimelineChart title="Taxa de postura" subtitle={`Ovos ÷ aves vivas · ${rangeText}`} data={series.rate} unit="%" valueLabel="Postura" decimals={1} showTotal={false} empty="Ainda não há postura registada neste período." color="#2D62ED" /></ChartCard>
        <LayerCurveCard data={data} includeFinished={finished} />
        <ChartCard><TimelineChart title="Ovos partidos" subtitle={`Ovos partidos por dia · ${rangeText}`} data={series.broken} unit=" ovos" valueLabel="Partidos" decimals={0} empty="Sem ovos partidos registados neste período." color="#B85F0A" /></ChartCard>
        <ChartCard><TimelineChart title="Mortalidade diária" subtitle={`Aves mortas · ${rangeText}`} data={series.deaths} unit=" aves" valueLabel="Mortes" decimals={0} empty="Sem mortalidade registada neste período." color="#D96970" /></ChartCard>
        <ChartCard><TimelineChart title="Consumo de ração" subtitle={`Consumo diário em kg · ${rangeText}`} data={series.feed} unit=" kg" valueLabel="Ração" decimals={1} empty="Ainda não há consumo de ração neste período." color="#7A55B8" /></ChartCard>
        <ChartCard><TimelineChart title="Consumo de água" subtitle={`Consumo diário em litros · ${rangeText}`} data={series.water} unit=" L" valueLabel="Água" decimals={1} empty="Ainda não há consumo de água neste período." color="#00A9C9" /></ChartCard>
      </section>

      <section id="economia" className="scroll-mt-24 space-y-3" aria-label="Custos, equilíbrio e previsão">
        <div><h2 className="font-bold text-[#272D3B]">Custos, ponto de equilíbrio e previsão</h2><p className="mt-1 text-sm text-[#6B7488]">Quanto custa cada favo, a partir de que postura compensa, quantos ovos esperar e o que muda se o preço ou a ração mudarem. É a mesma análise do painel.</p></div>
        <LayersAnalysisPanel key={refresh} from={from} to={to} batch={batch || null} hideInsights onPricesSaved={changed} />
      </section>

      <Records batchId={batch} from={from} codes={codes} activeIds={activeIds} refresh={refresh} onChanged={changed} />
    </>}
  </div>
}
