'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, ChevronDown, ChevronUp, ClipboardList, Pencil, Plus, RefreshCw, RotateCcw, Search, TrendingDown, CheckCircle2 } from 'lucide-react'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BatchIndicators } from '@/components/batches/batch-indicators'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { LOSS_CAUSES, LOSS_TYPE_LABELS, batchPhase, birdTypeLabel, formatAge, formatDate, formatNumber, phaseSegments, statusClass, statusLabel } from '@/lib/batches/labels'

type Flock = {
  id: string
  batch_code: string
  bird_type: string
  birds_count: number
  alive_count?: number
  mortality_total?: number
  culled_total?: number
  mortality_rate?: number
  age_days?: number | null
  status: string
  start_date: string
  end_date?: string | null
  genetics?: string | null
  facility_location?: string | null
}

const today = () => new Date().toISOString().slice(0, 10)
const field = 'w-full rounded-lg border border-[#E3E9F5] bg-white px-3 py-2.5 text-sm text-[#3A4256]'
const label = 'space-y-1 text-sm font-medium text-[#5F5E73]'

async function readJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<{ error?: string }>
}

/** Barra com as fases do ciclo e um marcador na idade actual. */
function CycleBar({ flock }: { flock: Flock }) {
  const config = phaseSegments(flock.bird_type)
  const age = flock.age_days
  if (!config || typeof age !== 'number') return <p className="text-sm text-[#6B7488]">Defina a data de entrada ou de nascimento para ver o ciclo.</p>
  const pct = (days: number) => Math.min(100, (days / config.scale) * 100)
  const colors = ['bg-[#CDEFE7]', 'bg-[#9DD9CB]', 'bg-[#2FB394]']
  const markerLeft = pct(age)
  return <div>
    <div className="relative">
      <div className="flex h-3 overflow-hidden rounded-full">
        {config.segments.map((segment, index) => <div key={segment.name} className={colors[index] ?? 'bg-[#2FB394]'} style={{ width: `${pct(segment.to + 1) - pct(segment.from)}%` }} title={`${segment.name}: dia ${segment.from} a ${segment.to}`} />)}
      </div>
      <span className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded bg-[#272D3B]" style={{ left: `${markerLeft}%` }} aria-hidden />
    </div>
    <div className="mt-2 flex text-xs text-[#6B7488]">
      {config.segments.map((segment) => <div key={segment.name} style={{ width: `${pct(segment.to + 1) - pct(segment.from)}%` }} className={batchPhase(flock.bird_type, age) === segment.name ? 'font-bold text-[#3A4256]' : ''}>{segment.name}<span className="block font-normal">{formatAge(segment.from)}</span></div>)}
    </div>
    <p className="mt-2 text-xs text-[#6B7488]">Idade atual: <strong className="text-[#3A4256]">{formatAge(age)}</strong> · fases de referência; ajuste ao manual da linhagem.</p>
  </div>
}

export function FlocksPage() {
  const [rows, setRows] = useState<Flock[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('active')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [lossFor, setLossFor] = useState<Flock | null>(null)
  const [loss, setLoss] = useState({ loss_type: 'mortality', quantity: '', loss_date: today(), cause: '', notes: '' })
  const [lossError, setLossError] = useState('')
  const [saving, setSaving] = useState(false)

  const [statusFor, setStatusFor] = useState<{ flock: Flock; next: 'finished' | 'active' } | null>(null)
  const [changing, setChanging] = useState(false)

  const load = useCallback(async (offset = 0, refresh = false) => {
    if (refresh) invalidateClientData('/api/batches')
    if (offset === 0) setLoading(true); else setLoadingMore(true)
    setError('')
    try {
      const data: unknown = await getClientJson(pagedEndpoint('/api/batches', offset))
      if (!Array.isArray(data)) throw new Error((data as { error?: string } | null)?.error || 'A resposta do servidor não tem o formato esperado.')
      const page = data.filter((item): item is Flock => !!item && typeof item === 'object')
      setRows((current) => offset === 0 ? page : [...current, ...page])
      setHasMore(page.length === CLIENT_PAGE_SIZE)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao carregar os bandos.')
    } finally {
      setLoading(false); setLoadingMore(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((row) =>
      (statusFilter === 'all' || row.status === statusFilter) &&
      (typeFilter === 'all' || row.bird_type === typeFilter) &&
      (!term || [row.batch_code, row.genetics, row.facility_location].some((value) => value?.toLowerCase().includes(term))))
  }, [rows, search, typeFilter, statusFilter])

  const kpis = useMemo(() => {
    const active = rows.filter((row) => row.status === 'active')
    const alive = active.reduce((sum, row) => sum + (row.alive_count ?? row.birds_count), 0)
    const initial = active.reduce((sum, row) => sum + row.birds_count, 0)
    const dead = active.reduce((sum, row) => sum + (row.mortality_total ?? 0), 0)
    const ages = active.map((row) => row.age_days).filter((value): value is number => typeof value === 'number')
    return {
      active: active.length,
      alive,
      mortality: initial > 0 ? Math.round((dead / initial) * 10000) / 100 : 0,
      avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
    }
  }, [rows])

  function openLoss(flock: Flock) {
    setLossFor(flock); setLossError('')
    setLoss({ loss_type: 'mortality', quantity: '', loss_date: today(), cause: '', notes: '' })
  }

  async function submitLoss() {
    if (!lossFor) return
    setLossError('')
    const quantity = Number(loss.quantity)
    if (!Number.isInteger(quantity) || quantity <= 0) { setLossError('Indique uma quantidade inteira maior que 0.'); return }
    setSaving(true)
    try {
      const response = await fetch(`/api/batches/${lossFor.id}/losses`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...loss, quantity }),
      })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível registar a baixa.')
      setNotice(`Baixa de ${formatNumber(quantity)} ${quantity === 1 ? 'ave registada' : 'aves registadas'} no lote ${lossFor.batch_code}.`)
      setLossFor(null)
      setRefreshKey((key) => key + 1)
      await load(0, true)
    } catch (cause) {
      setLossError(cause instanceof Error ? cause.message : 'Falha ao registar a baixa.')
    } finally { setSaving(false) }
  }

  async function confirmStatus() {
    if (!statusFor) return
    setChanging(true); setError('')
    try {
      const response = await fetch(`/api/batches/${statusFor.flock.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusFor.next }),
      })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível alterar o estado.')
      setNotice(statusFor.next === 'finished' ? `Lote ${statusFor.flock.batch_code} terminado.` : `Lote ${statusFor.flock.batch_code} reaberto.`)
      setStatusFor(null)
      await load(0, true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao alterar o estado.')
      setStatusFor(null)
    } finally { setChanging(false) }
  }

  const actionBtn = 'inline-flex items-center gap-1 rounded-md border border-[#E3E9F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A4256] hover:bg-[#F4F7FE]'
  const kpiCard = 'rounded-xl border border-[#E3E9F5] bg-white p-5'

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 rounded-[20px] bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-white/10 p-3"><Activity className="h-5 w-5" /></span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D5DDEE]">Gestão integrada</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Bandos em produção</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#E3E9F5]">Acompanhe o ciclo, as aves vivas e a mortalidade de cada bando, e registe baixas ou encerre lotes.</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        <button onClick={() => void load(0, true)} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Atualizar</button>
        <Link href="/modules/batches/create" className="inline-flex items-center gap-2 rounded-lg bg-[#CDEFE7] px-4 py-2.5 text-sm font-bold text-[#3A4256] hover:bg-white"><Plus className="h-4 w-4" />Novo bando</Link>
      </div>
    </section>

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"><span>{notice}</span><button type="button" onClick={() => setNotice('')} className="font-semibold underline">Fechar</button></div>}
    {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span>{error}</span><button type="button" onClick={() => setError('')} className="font-semibold underline">Fechar</button></div>}

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Bandos ativos</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.active)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Aves vivas (ativos)</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.alive)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Mortalidade acumulada</p><p className={`mt-2 text-2xl font-bold ${kpis.mortality >= 5 ? 'text-red-700' : 'text-[#3A4256]'}`}>{loading ? '…' : `${kpis.mortality.toLocaleString('pt-MZ')}%`}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Idade média</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatAge(kpis.avgAge)}</p></div>
    </section>

    <section className="grid gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="relative sm:col-span-2 lg:col-span-1"><span className="sr-only">Pesquisar</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA4BA]" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Código, genética ou galpão" className={`${field} pl-9`} /></label>
      <select aria-label="Tipo de ave" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={field}><option value="all">Todos os tipos</option><option value="layers">Postura</option><option value="broilers">Corte</option><option value="breeders">Reprodução</option></select>
      <select aria-label="Estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={field}><option value="active">Ativos</option><option value="finished">Finalizados</option><option value="ended">Culminados</option><option value="all">Todos os estados</option></select>
      <button type="button" onClick={() => { setSearch(''); setTypeFilter('all'); setStatusFilter('active') }} className="rounded-lg border border-[#E3E9F5] px-3 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Limpar filtros</button>
    </section>

    <section className="overflow-hidden rounded-xl border border-[#E3E9F5] bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-[#EDF1FB] px-5 py-4"><h2 className="font-bold text-[#3A4256]">Bandos</h2><span className="text-sm text-[#6B7488]">{loading ? '' : `${filtered.length} de ${rows.length}`}</span></div>
      {loading ? <div className="p-8 text-center text-sm text-[#6B7488]">A carregar bandos…</div>
        : filtered.length === 0 ? <div className="p-10 text-center"><Activity className="mx-auto h-8 w-8 text-[#9AA4BA]" /><p className="mt-3 text-sm font-semibold text-[#2FB394]">{rows.length === 0 ? 'Ainda não existem bandos registados.' : 'Nenhum bando corresponde aos filtros.'}</p>{rows.length === 0 && <Link href="/modules/batches/create" className="mt-3 inline-block text-sm font-semibold text-[#2FB394] underline">Registar o primeiro lote</Link>}</div>
        : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr>{['Lote', 'Tipo', 'Galpão', 'Fase · idade', 'Aves vivas', 'Mortalidade', 'Estado', 'Ações'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>{filtered.map((row) => {
            const open = expanded === row.id
            const phase = batchPhase(row.bird_type, row.age_days)
            const isActive = row.status === 'active'
            return <Fragment key={row.id}>
              <tr className="border-t border-[#EDF1FB] align-middle hover:bg-[#F4F7FE]">
                <td className="px-4 py-3"><Link href={`/modules/batches/${row.id}/registos`} className="font-semibold text-[#3A4256] hover:text-[#2FB394] hover:underline">{row.batch_code}</Link><p className="text-xs text-[#6B7488]">Início {formatDate(row.start_date)}{row.end_date ? ` · fim ${formatDate(row.end_date)}` : ''}</p></td>
                <td className="px-4 py-3 text-[#5F5E73]">{birdTypeLabel(row.bird_type)}{row.genetics && <p className="text-xs text-[#6B7488]">{row.genetics}</p>}</td>
                <td className="px-4 py-3 text-[#5F5E73]">{row.facility_location || '—'}</td>
                <td className="px-4 py-3 text-[#5F5E73]">{phase ?? '—'}<p className="text-xs text-[#6B7488]">{formatAge(row.age_days)}</p></td>
                <td className="px-4 py-3"><strong className="text-[#3A4256]">{formatNumber(row.alive_count ?? row.birds_count)}</strong><span className="text-[#6B7488]"> / {formatNumber(row.birds_count)}</span></td>
                <td className={`px-4 py-3 ${(row.mortality_rate ?? 0) >= 5 ? 'font-semibold text-red-700' : 'text-[#5F5E73]'}`}>{(row.mortality_rate ?? 0).toLocaleString('pt-MZ')}%</td>
                <td className="px-4 py-3"><span className={`rounded px-2 py-1 text-xs font-semibold ${statusClass(row.status)}`}>{statusLabel(row.status)}</span></td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setExpanded(open ? null : row.id)} aria-expanded={open} className={actionBtn}>{open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}Ciclo</button>
                  {isActive && <button type="button" onClick={() => openLoss(row)} className={actionBtn}><TrendingDown className="h-3.5 w-3.5" />Baixa</button>}
                  <Link href={`/modules/batches/${row.id}/registos`} className={actionBtn}><ClipboardList className="h-3.5 w-3.5" />Registos</Link>
                  <Link href={`/modules/batches/${row.id}/edit`} className={actionBtn}><Pencil className="h-3.5 w-3.5" />Editar</Link>
                  {isActive ? <button type="button" onClick={() => setStatusFor({ flock: row, next: 'finished' })} className={actionBtn}><CheckCircle2 className="h-3.5 w-3.5" />Terminar</button>
                    : <button type="button" onClick={() => setStatusFor({ flock: row, next: 'active' })} className={actionBtn}><RotateCcw className="h-3.5 w-3.5" />Reabrir</button>}
                </div></td>
              </tr>
              {open && <tr className="border-t border-[#EDF1FB] bg-[#FAFBFF]"><td colSpan={8} className="space-y-5 px-5 py-5">
                <div className="grid gap-4 md:grid-cols-4">
                  <div><p className="text-xs text-[#6B7488]">Aves alojadas</p><p className="font-bold text-[#3A4256]">{formatNumber(row.birds_count)}</p></div>
                  <div><p className="text-xs text-[#6B7488]">Mortalidade</p><p className="font-bold text-[#3A4256]">{formatNumber(row.mortality_total ?? 0)}</p></div>
                  <div><p className="text-xs text-[#6B7488]">Descartes</p><p className="font-bold text-[#3A4256]">{formatNumber(row.culled_total ?? 0)}</p></div>
                  <div><p className="text-xs text-[#6B7488]">Aves vivas</p><p className="font-bold text-[#3A4256]">{formatNumber(row.alive_count ?? row.birds_count)}</p></div>
                </div>
                <CycleBar flock={row} />
                <Link href={`/modules/production/classification?batch=${row.id}`} className="inline-flex items-center gap-2 rounded-lg border border-[#E3E9F5] bg-white px-3 py-2 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">Classificar este bando (ovos ou aves)</Link>
                <BatchIndicators batchId={row.id} refreshKey={refreshKey} />
              </td></tr>}
            </Fragment>
          })}</tbody>
        </table></div>}
    </section>

    {hasMore && <div className="flex justify-center"><button onClick={() => void load(rows.length)} disabled={loadingMore} className="rounded-lg border border-[#E3E9F5] bg-white px-5 py-2.5 text-sm font-semibold text-[#5F5E73] shadow-sm hover:bg-[#F4F7FE] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar mais bandos'}</button></div>}

    <Dialog open={lossFor !== null} onOpenChange={(openState) => { if (!openState && !saving) setLossFor(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registar baixa · {lossFor?.batch_code}</DialogTitle>
          <DialogDescription>Aves vivas agora: {formatNumber(lossFor?.alive_count ?? lossFor?.birds_count)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Tipo<select className={field} value={loss.loss_type} onChange={(e) => setLoss({ ...loss, loss_type: e.target.value })}>{Object.entries(LOSS_TYPE_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
          <label className={label}>Quantidade<input className={field} type="number" min={1} step={1} inputMode="numeric" value={loss.quantity} onChange={(e) => setLoss({ ...loss, quantity: e.target.value })} /></label>
          <label className={label}>Data<input className={field} type="date" max={today()} min={lossFor?.start_date?.slice(0, 10)} value={loss.loss_date} onChange={(e) => setLoss({ ...loss, loss_date: e.target.value })} /></label>
          <label className={label}>Causa<select className={field} value={loss.cause} onChange={(e) => setLoss({ ...loss, cause: e.target.value })}><option value="">Não indicada</option>{LOSS_CAUSES.map((cause) => <option key={cause} value={cause}>{cause}</option>)}</select></label>
          <label className={`${label} sm:col-span-2`}>Notas<textarea className={field} rows={2} value={loss.notes} onChange={(e) => setLoss({ ...loss, notes: e.target.value })} /></label>
        </div>
        {lossError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{lossError}</p>}
        <DialogFooter>
          <button type="button" onClick={() => setLossFor(null)} disabled={saving} className="rounded-lg border border-[#E3E9F5] px-4 py-2 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Cancelar</button>
          <button type="button" onClick={() => void submitLoss()} disabled={saving} className="rounded-lg bg-[#3A4256] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'A guardar…' : 'Registar baixa'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ConfirmDialog
      isOpen={statusFor !== null}
      title={statusFor?.next === 'finished' ? 'Terminar lote' : 'Reabrir lote'}
      message={statusFor?.next === 'finished'
        ? `O lote ${statusFor?.flock.batch_code} passa a Finalizado, com data de término de hoje. O histórico é mantido.`
        : `O lote ${statusFor?.flock.batch_code} volta a Ativo e a data de término é removida.`}
      confirmText={statusFor?.next === 'finished' ? 'Terminar' : 'Reabrir'}
      isLoading={changing}
      onConfirm={() => void confirmStatus()}
      onCancel={() => setStatusFor(null)}
    />
  </div>
}
