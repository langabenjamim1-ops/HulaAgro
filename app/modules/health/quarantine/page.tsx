'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Bug,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  Plus,
  Search,
  ShieldAlert,
  Syringe,
  Thermometer,
  Timer,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type QuarantineStatus = 'active' | 'extended' | 'released' | 'cancelled'

interface QuarantineRecord {
  id: string
  batch_id: string | null
  batch_code?: string | null
  start_date: string
  expected_end_date?: string | null
  release_date?: string | null
  reason: string
  birds_quarantined: number
  area_location: string
  status: QuarantineStatus
  notes?: string | null
}

interface BatchOption {
  id: string
  batch_code: string
}

interface FormState {
  batch_id: string
  start_date: string
  expected_end_date: string
  release_date: string
  reason: string
  birds_quarantined: string
  area_location: string
  status: QuarantineStatus
  notes: string
}

const STATUS_META: Record<QuarantineStatus, { label: string; badgeClass: string }> = {
  active: { label: 'Ativa', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  extended: { label: 'Prorrogada', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  released: { label: 'Liberada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

function addDaysISO(baseDate: string, days: number) {
  const parsed = new Date(`${baseDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return ''
  parsed.setDate(parsed.getDate() + days)
  return parsed.toISOString().slice(0, 10)
}

function daysBetween(startDate: string, endDate?: string | null) {
  const start = new Date(`${startDate.slice(0, 10)}T00:00:00`)
  const end = endDate ? new Date(`${endDate.slice(0, 10)}T00:00:00`) : new Date()
  end.setHours(0, 0, 0, 0)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000))
}

function emptyForm(): FormState {
  const today = new Date().toISOString().slice(0, 10)
  return {
    batch_id: '',
    start_date: today,
    expected_end_date: addDaysISO(today, 14),
    release_date: '',
    reason: '',
    birds_quarantined: '0',
    area_location: '',
    status: 'active',
    notes: '',
  }
}

export default function QuarantinePage() {
  const [records, setRecords] = useState<QuarantineRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | QuarantineStatus>('all')
  const [batchFilter, setBatchFilter] = useState<string>('all')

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
    try {
      const data = await getClientJson<BatchOption[]>('/api/batches').catch(() => [])
      if (Array.isArray(data)) {
        setBatches(data.map((b) => ({ id: b.id, batch_code: b.batch_code })))
      }
    } catch {
      // Optional batch lookup
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/health/quarantine', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os registos de quarentena.')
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
      start_date: record.start_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      expected_end_date: record.expected_end_date?.slice(0, 10) || '',
      release_date: record.release_date?.slice(0, 10) || '',
      reason: record.reason || '',
      birds_quarantined: String(record.birds_quarantined ?? 0),
      area_location: record.area_location || '',
      status: (record.status in STATUS_META ? record.status : 'active') as QuarantineStatus,
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const birds = Number(form.birds_quarantined || 0)
    if (!form.start_date) {
      setFormError('Indique a data de início da quarentena.')
      return
    }
    if (!form.reason.trim()) {
      setFormError('Indique o motivo do isolamento.')
      return
    }
    if (!form.area_location.trim()) {
      setFormError('Indique o local ou área de isolamento.')
      return
    }
    if (!Number.isInteger(birds) || birds < 0) {
      setFormError('A quantidade de aves tem de ser um número inteiro não negativo.')
      return
    }
    if (form.expected_end_date && form.expected_end_date < form.start_date) {
      setFormError('A previsão de término não pode ser anterior ao início.')
      return
    }
    if (form.release_date && form.release_date < form.start_date) {
      setFormError('A data de liberação não pode ser anterior ao início.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/health/quarantine/${editingId}` : '/api/health/quarantine'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          start_date: form.start_date,
          expected_end_date: form.expected_end_date || null,
          release_date: form.release_date || null,
          reason: form.reason.trim(),
          birds_quarantined: birds,
          area_location: form.area_location.trim(),
          status: form.status,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o registo de quarentena.')
      }

      invalidateClientData('/api/health/quarantine')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar quarentena.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/health/quarantine/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar registo de quarentena')
      invalidateClientData('/api/health/quarantine')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar quarentena.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (batchFilter !== 'all' && (record.batch_id || '') !== batchFilter) return false
      if (!q) return true
      return [
        record.batch_code,
        record.reason,
        record.area_location,
        record.notes,
        STATUS_META[record.status]?.label,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, statusFilter, batchFilter])

  const stats = useMemo(() => {
    let activeCount = 0
    let releasedCount = 0
    let birdsIsolated = 0
    for (const r of records) {
      if (r.status === 'active' || r.status === 'extended') {
        activeCount += 1
        birdsIsolated += Number(r.birds_quarantined || 0)
      } else if (r.status === 'released') {
        releasedCount += 1
      }
    }
    return {
      total: records.length,
      activeCount,
      releasedCount,
      birdsIsolated,
    }
  }, [records])

  const columns = [
    {
      key: 'start_date',
      label: 'Período',
      render: (value: string, row: QuarantineRecord) => {
        const startFmt = value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'
        const endRaw = row.release_date || row.expected_end_date
        const endFmt = endRaw ? new Date(`${endRaw.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : null
        const days = daysBetween(value, row.release_date)
        return (
          <div>
            <p className="font-medium text-[#3A4256]">
              {startFmt}
              {endFmt ? ` → ${endFmt}` : ''}
            </p>
            <p className="text-xs text-[#6B7488]">
              {row.status === 'released' ? `Durou ${days} dia(s)` : `${days} dia(s) em isolamento`}
            </p>
          </div>
        )
      },
    },
    {
      key: 'batch_code',
      label: 'Lote / Área',
      render: (value: string | null, row: QuarantineRecord) => (
        <div>
          <p className="font-semibold text-[#3A4256]">{value || 'Aves recém-chegadas / Geral'}</p>
          <p className="text-xs text-[#6B7488]">{row.area_location}</p>
        </div>
      ),
    },
    {
      key: 'reason',
      label: 'Motivo',
      render: (value: string) => <span className="line-clamp-2 max-w-xs text-[#3A4256]">{value}</span>,
    },
    {
      key: 'birds_quarantined',
      label: 'Aves isoladas',
      render: (value: number) => Number(value || 0).toLocaleString('pt-MZ'),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: QuarantineStatus) => {
        const meta = STATUS_META[value] || STATUS_META.active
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
            href="/modules/health"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Sanidade
          </Link>
          <PageHeader
            title="Quarentena"
            description="Acompanhe períodos de isolamento sanitário, prazos previstos e liberação das aves."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Nova quarentena
        </button>
      </div>

      {/* Navegação rápida para as restantes áreas do módulo de Sanidade */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Outras áreas de Sanidade:</span>
        <Link
          href="/modules/health/records"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Activity className="h-3.5 w-3.5 text-[#2FB394]" />
          Registos de saúde
        </Link>
        <Link
          href="/modules/health/vaccination"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Syringe className="h-3.5 w-3.5 text-[#2FB394]" />
          Vacinação
        </Link>
        <Link
          href="/modules/health/diseases"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Bug className="h-3.5 w-3.5 text-[#2FB394]" />
          Doenças
        </Link>
        <Link
          href="/modules/health/medicines"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Thermometer className="h-3.5 w-3.5 text-[#2FB394]" />
          Medicamentos
        </Link>
      </div>

      {/* Resumo de quarentena */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Total de registos</span>
            <Timer className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Em isolamento ativo</span>
            <Clock3 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.activeCount}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Aves isoladas agora</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">{stats.birdsIsolated.toLocaleString('pt-MZ')}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Liberadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.releasedCount}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por lote, motivo ou área..."
            className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filtrar por lote"
          className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os lotes</option>
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.batch_code}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | QuarantineStatus)}
          aria-label="Filtrar por estado"
          className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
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
            className="rounded-xl border border-[#E3E9F5] bg-white px-5 py-2 text-sm font-semibold text-[#5F5E73] transition-colors hover:bg-[#F4F7FE] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar quarentenas anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Quarentena */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#3A4256]">
                  {editingId ? 'Editar período de quarentena' : 'Novo período de quarentena'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7488]">
                  Defina o local de isolamento, o motivo, o prazo previsto e registe a liberação quando concluída.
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
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => {
                      const next = e.target.value as QuarantineStatus
                      const today = new Date().toISOString().slice(0, 10)
                      setForm((f) => ({
                        ...f,
                        status: next,
                        release_date: next === 'released' && !f.release_date ? today : f.release_date,
                      }))
                    }}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Lote associado
                  <select
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Aves recém-chegadas / Sem lote</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.batch_code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Local / Área de isolamento
                  <input
                    type="text"
                    required
                    value={form.area_location}
                    onChange={(e) => setForm((f) => ({ ...f, area_location: e.target.value }))}
                    placeholder="Ex: Box Quarentena 1, Galpão Isolado..."
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Aves em quarentena
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.birds_quarantined}
                    onChange={(e) => setForm((f) => ({ ...f, birds_quarantined: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Motivo do isolamento
                <input
                  type="text"
                  required
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Ex: Chegada de novo lote, suspeita respiratória, observação pós-surto..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Data de início
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Previsão de término
                  <input
                    type="date"
                    value={form.expected_end_date}
                    onChange={(e) => setForm((f) => ({ ...f, expected_end_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Data de liberação
                  <input
                    type="date"
                    value={form.release_date}
                    onChange={(e) => setForm((f) => ({ ...f, release_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#6B7488]">Definir previsão rápida:</span>
                {[7, 14, 21].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        expected_end_date: addDaysISO(f.start_date, days),
                      }))
                    }
                    className="rounded-lg bg-[#F4F7FE] px-2.5 py-1 font-semibold text-[#3A4256] hover:bg-[#E3E9F5]"
                  >
                    +{days} dias
                  </button>
                ))}
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Observações / Critérios de liberação
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Protocolo de biossegurança, exames efetuados, aprovação veterinária para saída..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar quarentena'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar registo de quarentena"
        message="Tem certeza que deseja eliminar este registo de quarentena? Esta ação não pode ser desfeita."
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
