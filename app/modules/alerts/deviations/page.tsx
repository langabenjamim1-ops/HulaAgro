'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  History,
  Lightbulb,
  Plus,
  Search,
  TrendingDown,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type DeviationStatus = 'open' | 'investigating' | 'resolved'

interface DeviationRecord {
  id: string
  batch_id: string | null
  batch_code?: string | null
  deviation_date: string
  deviation_type: string
  expected_value?: number | null
  actual_value?: number | null
  deviation_percentage?: number | null
  action_taken?: string | null
  status: DeviationStatus
}

interface BatchOption {
  id: string
  batch_code: string
}

interface FormState {
  batch_id: string
  deviation_date: string
  deviation_type: string
  expected_value: string
  actual_value: string
  action_taken: string
  status: DeviationStatus
}

const STATUS_META: Record<DeviationStatus, { label: string; badgeClass: string }> = {
  open: { label: 'Aberto', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  investigating: { label: 'Em análise', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  resolved: { label: 'Resolvido', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

const DEVIATION_PARAMS = [
  'Peso médio (g)',
  'Conversão alimentar (CA)',
  'Taxa de mortalidade (%)',
  'Taxa de postura (%)',
  'Consumo de água (L)',
  'Consumo de ração (kg)',
  'Temperatura (°C)',
  'Humidade (%)',
]

function emptyForm(): FormState {
  return {
    batch_id: '',
    deviation_date: new Date().toISOString().slice(0, 10),
    deviation_type: 'Peso médio (g)',
    expected_value: '',
    actual_value: '',
    action_taken: '',
    status: 'open',
  }
}

export default function DeviationsPage() {
  const [records, setRecords] = useState<DeviationRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [batchFilter, setBatchFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | DeviationStatus>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void Promise.all([fetchRecords(), fetchBatches()])
  }, [])

  async function fetchBatches() {
    const data = await getClientJson<BatchOption[]>('/api/batches').catch(() => [])
    if (Array.isArray(data)) {
      setBatches(data.map((b) => ({ id: b.id, batch_code: b.batch_code })))
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/deviations', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os desvios técnicos.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm())
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const record = records.find((item) => item.id === id)
    if (!record) return
    setEditingId(id)
    setForm({
      batch_id: record.batch_id || '',
      deviation_date: record.deviation_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      deviation_type: record.deviation_type || '',
      expected_value: record.expected_value != null ? String(record.expected_value) : '',
      actual_value: record.actual_value != null ? String(record.actual_value) : '',
      action_taken: record.action_taken || '',
      status: (record.status in STATUS_META ? record.status : 'open') as DeviationStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  const computedPct = useMemo(() => {
    const exp = Number(form.expected_value)
    const act = Number(form.actual_value)
    if (!form.expected_value.trim() || !form.actual_value.trim() || !Number.isFinite(exp) || !Number.isFinite(act) || exp === 0) {
      return null
    }
    return Math.round(((act - exp) / Math.abs(exp)) * 10000) / 100
  }, [form.expected_value, form.actual_value])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (!form.deviation_type.trim()) {
      setFormError('Indique o parâmetro com desvio.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/deviations/${editingId}` : '/api/deviations'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          deviation_date: form.deviation_date,
          deviation_type: form.deviation_type.trim(),
          expected_value: form.expected_value.trim() ? Number(form.expected_value) : null,
          actual_value: form.actual_value.trim() ? Number(form.actual_value) : null,
          deviation_percentage: computedPct,
          action_taken: form.action_taken.trim() || null,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o desvio.')
      }

      invalidateClientData('/api/deviations')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar desvio.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/deviations/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar desvio.')
      invalidateClientData('/api/deviations')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar desvio.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (batchFilter !== 'all' && (record.batch_id || '') !== batchFilter) return false
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (!q) return true
      return [record.batch_code, record.deviation_type, record.action_taken]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, batchFilter, statusFilter])

  const stats = useMemo(() => {
    let open = 0
    let resolved = 0
    for (const r of records) {
      if (r.status === 'resolved') resolved += 1
      else open += 1
    }
    return { total: records.length, open, resolved }
  }, [records])

  const columns = [
    {
      key: 'deviation_date',
      label: 'Data',
      render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'batch_code',
      label: 'Lote',
      render: (v: string | null) => <span className="font-medium text-[#292F29]">{v || 'Geral'}</span>,
    },
    { key: 'deviation_type', label: 'Parâmetro' },
    {
      key: 'expected_value',
      label: 'Esperado vs Registado',
      render: (_v: number | null, row: DeviationRecord) => (
        <span className="whitespace-nowrap text-xs">
          {row.expected_value ?? '—'} → <strong className="text-[#292F29]">{row.actual_value ?? '—'}</strong>
        </span>
      ),
    },
    {
      key: 'deviation_percentage',
      label: 'Desvio',
      render: (v: number | null) =>
        v != null ? (
          <span className={`font-semibold ${Math.abs(v) >= 10 ? 'text-red-600' : 'text-amber-700'}`}>
            {v > 0 ? `+${v}%` : `${v}%`}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: DeviationStatus) => {
        const meta = STATUS_META[value] || STATUS_META.open
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        )
      },
    },
  ]

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/modules/alerts"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Alertas
          </Link>
          <PageHeader
            title="Desvios técnicos"
            description="Compare valores reais com as metas esperadas por lote e acompanhe as ações corretivas."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo desvio
        </button>
      </div>

      {/* Navegação rápida */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Outras áreas de Alertas:</span>
        <Link href="/modules/alerts/critical" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <BellRing className="h-3.5 w-3.5 text-[#34472D]" />
          Alertas críticos
        </Link>
        <Link href="/modules/alerts/suggestions" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Lightbulb className="h-3.5 w-3.5 text-[#34472D]" />
          Sugestões de ajuste
        </Link>
        <Link href="/modules/alerts/decisions" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <History className="h-3.5 w-3.5 text-[#34472D]" />
          Histórico de decisões
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total de desvios</span>
            <TrendingDown className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Em aberto / análise</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.open}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Resolvidos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.resolved}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar parâmetro, lote ou ação..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filtrar por lote"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os lotes</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.batch_code}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | DeviationStatus)}
          aria-label="Filtrar por estado"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <CRUDTable
        columns={columns}
        data={filteredRecords}
        onEdit={openEditModal}
        onDelete={(id) => setDeleteId(id)}
        loading={loading}
      />

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void fetchRecords(records.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar mais desvios'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Desvio */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar desvio técnico' : 'Novo desvio técnico'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  A percentagem de desvio é calculada automaticamente a partir do valor esperado e do registado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Data
                  <input
                    type="date"
                    required
                    value={form.deviation_date}
                    onChange={(e) => setForm((f) => ({ ...f, deviation_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Lote
                  <select
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Geral</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as DeviationStatus }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(STATUS_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Parâmetro / Tipo de desvio
                <input
                  type="text"
                  required
                  list="deviation-params-list"
                  value={form.deviation_type}
                  onChange={(e) => setForm((f) => ({ ...f, deviation_type: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <datalist id="deviation-params-list">
                  {DEVIATION_PARAMS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Valor esperado
                  <input
                    type="number"
                    step="0.01"
                    value={form.expected_value}
                    onChange={(e) => setForm((f) => ({ ...f, expected_value: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Valor registado
                  <input
                    type="number"
                    step="0.01"
                    value={form.actual_value}
                    onChange={(e) => setForm((f) => ({ ...f, actual_value: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <div className="flex flex-col justify-end">
                  <span className="text-xs font-medium text-[#737B72]">Desvio calculado</span>
                  <div className="mt-1 rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] px-3 py-2 text-sm font-bold text-[#292F29]">
                    {computedPct != null ? (computedPct > 0 ? `+${computedPct}%` : `${computedPct}%`) : '—'}
                  </div>
                </div>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Ação corretiva tomada
                <textarea
                  rows={2}
                  value={form.action_taken}
                  onChange={(e) => setForm((f) => ({ ...f, action_taken: e.target.value }))}
                  placeholder="Ajuste de ração, ventilação, inspeção sanitária..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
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
                  className="rounded-xl border border-[#E5E8E2] px-4 py-2.5 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar desvio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar desvio técnico"
        message="Tem certeza que deseja eliminar este desvio técnico? Esta ação não pode ser desfeita."
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}
