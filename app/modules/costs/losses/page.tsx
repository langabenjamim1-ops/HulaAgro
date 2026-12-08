'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ChevronLeft,
  ExternalLink,
  HeartPulse,
  Layers,
  Plus,
  Search,
  Skull,
  Trash2,
  Wallet,
  Wheat,
  Wrench,
  X,
} from 'lucide-react'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type LossType = 'mortality' | 'culled'

interface LossRecord {
  id: string
  batch_id: string
  batch_code?: string | null
  loss_date: string
  quantity: number
  loss_type: LossType
  cause?: string | null
  notes?: string | null
  unit_cost?: number
  estimated_loss_value?: number
}

interface BatchOption {
  id: string
  batch_code: string
  status?: string
  alive_count?: number
}

interface FormState {
  batch_id: string
  loss_date: string
  loss_type: LossType
  quantity: string
  cause: string
  notes: string
}

const LOSS_META: Record<LossType, { label: string; badgeClass: string }> = {
  mortality: { label: 'Mortalidade', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  culled: { label: 'Descarte', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
}

const COMMON_CAUSES = [
  'Doença / Suspeita sanitária',
  'Calor excessivo / Stress térmico',
  'Esmagamento / Amontoamento',
  'Morte súbita / Ascite',
  'Descarte por baixo desenvolvimento',
  'Ataque de predador / Acidente',
]

function emptyForm(defaultBatchId = ''): FormState {
  return {
    batch_id: defaultBatchId,
    loss_date: new Date().toISOString().slice(0, 10),
    loss_type: 'mortality',
    quantity: '1',
    cause: '',
    notes: '',
  }
}

function formatMoney(value: number) {
  return `MZN ${Number(value || 0).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export default function LossesPage() {
  const [records, setRecords] = useState<LossRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | LossType>('all')
  const [batchFilter, setBatchFilter] = useState<string>('all')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<FormState>(() => emptyForm())
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<LossRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void Promise.all([fetchRecords(), fetchBatches()])
  }, [])

  async function fetchBatches() {
    const data = await getClientJson<BatchOption[]>('/api/batches').catch(() => [])
    if (Array.isArray(data)) {
      setBatches(
        data.map((b) => ({
          id: b.id,
          batch_code: b.batch_code,
          status: b.status,
          alive_count: b.alive_count,
        }))
      )
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/costs/losses', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar as perdas e mortalidade.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  function openCreateModal() {
    const firstActive = batches.find((b) => b.status === 'active') || batches[0]
    setForm(emptyForm(firstActive?.id || ''))
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (!form.batch_id) {
      setFormError('Selecione o lote afetado.')
      return
    }
    const qty = Number(form.quantity)
    if (!Number.isInteger(qty) || qty <= 0) {
      setFormError('A quantidade deve ser um número inteiro maior que 0.')
      return
    }

    try {
      setSaving(true)
      const response = await fetch(`/api/batches/${form.batch_id}/losses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loss_date: form.loss_date,
          loss_type: form.loss_type,
          quantity: qty,
          cause: form.cause.trim() || null,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível registar a baixa.')
      }

      invalidateClientData('/api/costs/losses')
      invalidateClientData('/api/batches')
      setModalOpen(false)
      await Promise.all([fetchRecords(), fetchBatches()])
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao registar baixa.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/batches/${deleteTarget.batch_id}/losses/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error('Falha ao remover registo de baixa.')
      invalidateClientData('/api/costs/losses')
      invalidateClientData('/api/batches')
      await Promise.all([fetchRecords(), fetchBatches()])
      setDeleteTarget(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao remover registo.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (typeFilter !== 'all' && record.loss_type !== typeFilter) return false
      if (batchFilter !== 'all' && record.batch_id !== batchFilter) return false
      if (dateStart && record.loss_date < dateStart) return false
      if (dateEnd && record.loss_date > dateEnd) return false
      if (!q) return true
      return [record.batch_code, record.cause, record.notes, LOSS_META[record.loss_type]?.label]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, typeFilter, batchFilter, dateStart, dateEnd, search])

  const stats = useMemo(() => {
    let totalBirds = 0
    let mortalityBirds = 0
    let culledBirds = 0
    let estimatedLoss = 0
    for (const r of filteredRecords) {
      const q = Number(r.quantity || 0)
      totalBirds += q
      if (r.loss_type === 'culled') culledBirds += q
      else mortalityBirds += q
      estimatedLoss += Number(r.estimated_loss_value || 0)
    }
    return { totalBirds, mortalityBirds, culledBirds, estimatedLoss }
  }, [filteredRecords])

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/modules/costs"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Custos
          </Link>
          <PageHeader
            title="Perdas e mortalidade"
            description="Acompanhe baixas por mortalidade ou descarte nos lotes e o respetivo impacto financeiro direto."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Registar perda / baixa
        </button>
      </div>

      {/* Navegação entre áreas de Custos */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Áreas de Custos:</span>
        <Link href="/modules/costs" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Layers className="h-3.5 w-3.5 text-[#2FB394]" />
          Todos
        </Link>
        <Link href="/modules/costs/feed" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Wheat className="h-3.5 w-3.5 text-[#2FB394]" />
          Ração
        </Link>
        <Link href="/modules/costs/health" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <HeartPulse className="h-3.5 w-3.5 text-[#2FB394]" />
          Saúde
        </Link>
        <Link href="/modules/costs/operational" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Wrench className="h-3.5 w-3.5 text-[#2FB394]" />
          Operacionais
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 font-medium text-white">
          <Skull className="h-3.5 w-3.5" />
          Perdas e mortalidade
        </span>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Total de baixas</span>
            <Skull className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">{stats.totalBirds.toLocaleString('pt-MZ')} aves</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Mortalidade</span>
            <Activity className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.mortalityBirds.toLocaleString('pt-MZ')} aves</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Descarte</span>
            <Activity className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.culledBirds.toLocaleString('pt-MZ')} aves</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Prejuízo direto est.</span>
            <Wallet className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 truncate text-xl font-bold text-[#3A4256]">{formatMoney(stats.estimatedLoss)}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar lote, causa ou observações..."
            className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | LossType)}
          aria-label="Filtrar por tipo de perda"
          className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary"
        >
          <option value="all">Todos os tipos</option>
          <option value="mortality">Mortalidade</option>
          <option value="culled">Descarte</option>
        </select>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filtrar por lote"
          className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary"
        >
          <option value="all">Todos os lotes</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.batch_code}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            aria-label="Data inicial"
            className="w-full rounded-xl border border-[#E3E9F5] bg-white px-2.5 py-2 text-xs text-[#3A4256] outline-none focus:border-primary"
          />
          <input
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            aria-label="Data final"
            className="w-full rounded-xl border border-[#E3E9F5] bg-white px-2.5 py-2 text-xs text-[#3A4256] outline-none focus:border-primary"
          />
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card">
          <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#E3E9F5] border-t-[#2FB394]" />
          <p className="text-sm text-[#6B7488]">A carregar perdas e mortalidade…</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#E3E9F5] bg-white px-6 py-12 text-center shadow-sm">
          <p className="font-semibold text-[#2FB394]">Sem perdas registadas</p>
          <p className="mt-1 text-sm text-[#6B7488]">
            Os registos de mortalidade e descarte dos lotes (incluindo os lançados no manejo diário) aparecem aqui.
          </p>
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[20px] bg-white shadow-card">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[680px] font-sans text-sm">
              <thead className="border-b border-[#E3E9F5] bg-[#EDF1FB]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Data</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Lote</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Tipo</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Quantidade</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Causa</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Prejuízo est.</th>
                  <th className="px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((row) => {
                  const meta = LOSS_META[row.loss_type] || LOSS_META.mortality
                  return (
                    <tr key={row.id} className="border-b border-[#EDF1FB] transition-colors last:border-0 hover:bg-[#F4F7FE]">
                      <td className="px-5 py-3.5 text-[#3A4256]">
                        {row.loss_date ? new Date(`${row.loss_date.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#3A4256]">{row.batch_code || 'Lote'}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-red-600">{row.quantity} aves</td>
                      <td className="px-5 py-3.5 text-[#3A4256]">{row.cause || row.notes || '—'}</td>
                      <td className="px-5 py-3.5 font-medium text-[#3A4256]">
                        {row.estimated_loss_value ? formatMoney(row.estimated_loss_value) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <Link
                            href={`/modules/batches/${row.batch_id}`}
                            title="Ver lote"
                            className="rounded-lg p-2 text-[#2FB394] hover:bg-[#E3F5F0]"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            title="Remover baixa"
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void fetchRecords(records.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E3E9F5] bg-white px-5 py-2 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar registos anteriores'}
          </button>
        </div>
      )}

      {/* Modal Registar Perda / Baixa */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#3A4256]">Registar perda / mortalidade</h2>
                <p className="mt-0.5 text-xs text-[#6B7488]">
                  A baixa será descontada automaticamente das aves vivas do lote selecionado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#6B7488] hover:bg-[#F4F7FE]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Lote afetado
                  <select
                    required
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Selecione o lote…</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_code}
                        {b.alive_count != null ? ` (${b.alive_count} vivas)` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Data da perda
                  <input
                    type="date"
                    required
                    value={form.loss_date}
                    onChange={(e) => setForm((f) => ({ ...f, loss_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Tipo de perda
                  <select
                    value={form.loss_type}
                    onChange={(e) => setForm((f) => ({ ...f, loss_type: e.target.value as LossType }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="mortality">Mortalidade</option>
                    <option value="culled">Descarte</option>
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Quantidade (aves)
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={form.quantity}
                    onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Causa provável
                <input
                  type="text"
                  list="loss-causes-list"
                  value={form.cause}
                  onChange={(e) => setForm((f) => ({ ...f, cause: e.target.value }))}
                  placeholder="Escolha ou escreva a causa..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <datalist id="loss-causes-list">
                  {COMMON_CAUSES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>

              <label className="block text-sm font-medium text-[#3A4256]">
                Observações
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Detalhes adicionais sobre a ocorrência..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? 'A guardar…' : 'Registar perda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Remover registo de perda"
        message="Tem certeza que deseja remover este registo de perda? As aves serão repostas na contagem do lote."
        confirmText="Remover"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
