'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  Bug,
  ChevronLeft,
  HeartPulse,
  Plus,
  Search,
  Syringe,
  Thermometer,
  Timer,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { POULTRY_DISEASES_DB } from '@/lib/health/poultry-diseases'

type HealthStatus = 'healthy' | 'illness' | 'treatment' | 'quarantine' | 'recovered'

interface HealthRecord {
  id: string
  batch_id: string | null
  batch_code?: string | null
  record_date: string
  health_status: HealthStatus
  disease_name?: string | null
  medication_applied?: string | null
  birds_affected?: number | null
  birds_recovered?: number | null
  notes?: string | null
}

interface BatchOption {
  id: string
  batch_code: string
  status?: string
}

interface FormState {
  batch_id: string
  record_date: string
  health_status: HealthStatus
  disease_name: string
  medication_applied: string
  birds_affected: string
  birds_recovered: string
  notes: string
}

const STATUS_META: Record<HealthStatus, { label: string; badgeClass: string }> = {
  healthy: { label: 'Saudável', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  illness: { label: 'Ocorrência / Doença', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  treatment: { label: 'Em tratamento', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  quarantine: { label: 'Quarentena', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' },
  recovered: { label: 'Recuperado', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
}

function emptyForm(): FormState {
  return {
    batch_id: '',
    record_date: new Date().toISOString().slice(0, 10),
    health_status: 'treatment',
    disease_name: '',
    medication_applied: '',
    birds_affected: '0',
    birds_recovered: '0',
    notes: '',
  }
}

export default function HealthRecordsPage() {
  const [records, setRecords] = useState<HealthRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [diseaseSuggestions, setDiseaseSuggestions] = useState<string[]>([])
  const [medicineSuggestions, setMedicineSuggestions] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | HealthStatus>('all')
  const [batchFilter, setBatchFilter] = useState<string>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void Promise.all([fetchRecords(), fetchAuxiliaryData()])
  }, [])

  async function fetchAuxiliaryData() {
    try {
      const batchesData = await getClientJson<BatchOption[]>('/api/batches').catch(() => [])
      if (Array.isArray(batchesData)) {
        setBatches(batchesData.map((b) => ({ id: b.id, batch_code: b.batch_code, status: b.status })))
      }
    } catch {
      // Optional auxiliary lookup
    }

    try {
      const [diseasesRes, medsRes] = await Promise.all([
        fetch('/api/diseases').then((r) => (r.ok ? r.json() : [])).catch(() => []),
        fetch('/api/medications').then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ])
      const farmDiseaseNames = Array.isArray(diseasesRes)
        ? diseasesRes
            .map((d: { disease_name?: string }) => d.disease_name)
            .filter((name): name is string => Boolean(name))
        : []
      const mergedDiseases = Array.from(
        new Set([...farmDiseaseNames, ...POULTRY_DISEASES_DB.map((d) => d.disease_name)])
      )
      setDiseaseSuggestions(mergedDiseases)
      if (Array.isArray(medsRes)) {
        setMedicineSuggestions(
          medsRes
            .map((m: { medication_name?: string; medicine_name?: string }) => m.medication_name || m.medicine_name)
            .filter((name): name is string => Boolean(name))
        )
      }
    } catch {
      // Catalogs are optional suggestions
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/health', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os registos de saúde.')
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
      record_date: record.record_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      health_status: (record.health_status in STATUS_META ? record.health_status : 'treatment') as HealthStatus,
      disease_name: record.disease_name || '',
      medication_applied: record.medication_applied || '',
      birds_affected: String(record.birds_affected ?? 0),
      birds_recovered: String(record.birds_recovered ?? 0),
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const affected = Number(form.birds_affected || 0)
    const recovered = Number(form.birds_recovered || 0)
    if (!Number.isInteger(affected) || affected < 0 || !Number.isInteger(recovered) || recovered < 0) {
      setFormError('As quantidades de aves têm de ser números inteiros não negativos.')
      return
    }
    if (affected > 0 && recovered > affected) {
      setFormError('O número de aves recuperadas não pode ser superior ao de aves afetadas.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/health/${editingId}` : '/api/health'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          record_date: form.record_date,
          health_status: form.health_status,
          disease_name: form.disease_name.trim() || null,
          medication_applied: form.medication_applied.trim() || null,
          birds_affected: affected,
          birds_recovered: recovered,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o registo de saúde.')
      }

      invalidateClientData('/api/health')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar registo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/health/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar registo')
      invalidateClientData('/api/health')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar registo de saúde.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (statusFilter !== 'all' && record.health_status !== statusFilter) return false
      if (batchFilter !== 'all' && (record.batch_id || '') !== batchFilter) return false
      if (!q) return true
      const haystack = [
        record.batch_code,
        record.disease_name,
        record.medication_applied,
        record.notes,
        STATUS_META[record.health_status]?.label,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [records, search, statusFilter, batchFilter])

  const stats = useMemo(() => {
    let activeCases = 0
    let totalAffected = 0
    let totalRecovered = 0
    for (const r of records) {
      if (r.health_status === 'illness' || r.health_status === 'treatment' || r.health_status === 'quarantine') {
        activeCases += 1
      }
      totalAffected += Number(r.birds_affected || 0)
      totalRecovered += Number(r.birds_recovered || 0)
    }
    return {
      total: records.length,
      activeCases,
      totalAffected,
      totalRecovered,
    }
  }, [records])

  const columns = [
    {
      key: 'record_date',
      label: 'Data',
      render: (value: string) => (value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'batch_code',
      label: 'Lote',
      render: (value: string | null) => (
        <span className="font-medium text-[#3A4256]">{value || 'Geral da exploração'}</span>
      ),
    },
    {
      key: 'health_status',
      label: 'Estado sanitário',
      render: (value: HealthStatus) => {
        const meta = STATUS_META[value] || {
          label: value || '—',
          badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
        }
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        )
      },
    },
    {
      key: 'disease_name',
      label: 'Ocorrência / Doença',
      render: (value: string | null) => value || '—',
    },
    {
      key: 'medication_applied',
      label: 'Tratamento / Medicamento',
      render: (value: string | null) => value || '—',
    },
    {
      key: 'birds_affected',
      label: 'Aves (Afet. / Recup.)',
      render: (_value: number | null, row: HealthRecord) => (
        <span className="whitespace-nowrap text-xs font-medium text-[#3A4256]">
          <span className="text-red-600">{row.birds_affected ?? 0}</span>
          {' / '}
          <span className="text-emerald-700">{row.birds_recovered ?? 0}</span>
        </span>
      ),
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
            title="Registos de saúde"
            description="Acompanhe ocorrências clínicas, tratamentos aplicados e recuperação por lote."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo registo
        </button>
      </div>

      {/* Navegação rápida para as restantes áreas do módulo de Sanidade */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Outras áreas de Sanidade:</span>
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
        <Link
          href="/modules/health/quarantine"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Timer className="h-3.5 w-3.5 text-[#2FB394]" />
          Quarentena
        </Link>
      </div>

      {/* Resumo clínico */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Total de registos</span>
            <Activity className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Casos ativos</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.activeCases}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Aves afetadas</span>
            <HeartPulse className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">{stats.totalAffected}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Aves recuperadas</span>
            <HeartPulse className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.totalRecovered}</p>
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
            placeholder="Pesquisar por lote, doença, medicamento..."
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
          onChange={(e) => setStatusFilter(e.target.value as 'all' | HealthStatus)}
          aria-label="Filtrar por estado sanitário"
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
            className="rounded-xl border border-[#E3E9F5] bg-white px-5 py-2 text-sm font-semibold text-[#5F5E73] transition-colors hover:bg-[#F4F7FE] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar registos anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Registo */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#3A4256]">
                  {editingId ? 'Editar registo de saúde' : 'Novo registo de saúde'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7488]">
                  Registe ocorrências clínicas e tratamentos do lote. Para gerir stock ou calendário vacinal, utilize as áreas dedicadas.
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
                  Data do registo
                  <input
                    type="date"
                    required
                    value={form.record_date}
                    onChange={(e) => setForm((f) => ({ ...f, record_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado sanitário
                  <select
                    value={form.health_status}
                    onChange={(e) => setForm((f) => ({ ...f, health_status: e.target.value as HealthStatus }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Lote associado
                <select
                  value={form.batch_id}
                  onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Sem lote específico (geral)</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.batch_code}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Doença / Ocorrência
                  <input
                    type="text"
                    list="health-diseases-list"
                    value={form.disease_name}
                    onChange={(e) => setForm((f) => ({ ...f, disease_name: e.target.value }))}
                    placeholder="Ex: Coccidiose, Coriza..."
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="health-diseases-list">
                    {diseaseSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Medicamento aplicado
                  <input
                    type="text"
                    list="health-medicines-list"
                    value={form.medication_applied}
                    onChange={(e) => setForm((f) => ({ ...f, medication_applied: e.target.value }))}
                    placeholder="Ex: Amprolium, Vitamina..."
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="health-medicines-list">
                    {medicineSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Aves afetadas
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.birds_affected}
                    onChange={(e) => setForm((f) => ({ ...f, birds_affected: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Aves recuperadas
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.birds_recovered}
                    onChange={(e) => setForm((f) => ({ ...f, birds_recovered: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Observações clínicas
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Sintomas observados, resposta ao tratamento, recomendações veterinárias..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar ocorrência'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar registo de saúde"
        message="Tem certeza que deseja eliminar este registo de saúde? Esta ação não pode ser desfeita."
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
