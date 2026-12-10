'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Bug,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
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

type VaccinationStatus = 'scheduled' | 'applied' | 'cancelled'

interface VaccinationRecord {
  id: string
  batch_id: string | null
  batch_code?: string | null
  facility_id: string | null
  facility_name?: string | null
  vaccine_name: string
  vaccine_type?: string | null
  status: VaccinationStatus
  scheduled_date?: string | null
  application_date?: string | null
  application_method?: string | null
  birds_vaccinated?: number | null
  dosage_volume_ml?: number | null
  reaction_observed?: string | null
  notes?: string | null
}

interface BatchOption {
  id: string
  batch_code: string
}

interface FacilityOption {
  id: string
  name: string
}

interface FormState {
  batch_id: string
  facility_id: string
  vaccine_name: string
  vaccine_type: string
  status: VaccinationStatus
  scheduled_date: string
  application_date: string
  application_method: string
  birds_vaccinated: string
  dosage_volume_ml: string
  reaction_observed: string
  notes: string
}

const STATUS_META: Record<VaccinationStatus, { label: string; badgeClass: string }> = {
  applied: { label: 'Aplicada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  scheduled: { label: 'Agendada', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  cancelled: { label: 'Cancelada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const VACCINE_TYPES = [
  'Newcastle',
  'Gumboro (IBD)',
  'Bronquite Infecciosa',
  'Bouba Aviária',
  'Marek',
  'Coriza Infecciosa',
  'Outra',
]

const APPLICATION_METHODS = [
  'Água de bebida',
  'Gotas oculares',
  'Spray / Nebulização',
  'Injetável (subcutânea/intramuscular)',
  'Punção na asa',
]

function emptyForm(): FormState {
  const today = new Date().toISOString().slice(0, 10)
  return {
    batch_id: '',
    facility_id: '',
    vaccine_name: '',
    vaccine_type: 'Newcastle',
    status: 'applied',
    scheduled_date: '',
    application_date: today,
    application_method: 'Água de bebida',
    birds_vaccinated: '0',
    dosage_volume_ml: '0',
    reaction_observed: '',
    notes: '',
  }
}

export default function VaccinationPage() {
  const [records, setRecords] = useState<VaccinationRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [facilities, setFacilities] = useState<FacilityOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VaccinationStatus>('all')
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
      const [batchesRes, facilitiesRes] = await Promise.all([
        getClientJson<BatchOption[]>('/api/batches').catch(() => []),
        fetch('/api/facilities').then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ])
      if (Array.isArray(batchesRes)) {
        setBatches(batchesRes.map((b) => ({ id: b.id, batch_code: b.batch_code })))
      }
      if (Array.isArray(facilitiesRes)) {
        setFacilities(facilitiesRes.map((f: { id: string; name: string }) => ({ id: f.id, name: f.name })))
      }
    } catch {
      // Optional lookups
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/vaccination', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os registos de vacinação.')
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
      facility_id: record.facility_id || '',
      vaccine_name: record.vaccine_name || '',
      vaccine_type: record.vaccine_type || 'Newcastle',
      status: (record.status in STATUS_META ? record.status : 'applied') as VaccinationStatus,
      scheduled_date: record.scheduled_date?.slice(0, 10) || '',
      application_date: record.application_date?.slice(0, 10) || '',
      application_method: record.application_method || 'Água de bebida',
      birds_vaccinated: String(record.birds_vaccinated ?? 0),
      dosage_volume_ml: String(record.dosage_volume_ml ?? 0),
      reaction_observed: record.reaction_observed || '',
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const birds = Number(form.birds_vaccinated || 0)
    const dosage = Number(form.dosage_volume_ml || 0)
    if (!form.vaccine_name.trim()) {
      setFormError('Indique o nome da vacina.')
      return
    }
    if (form.status === 'applied' && !form.application_date) {
      setFormError('Indique a data de aplicação da vacina.')
      return
    }
    if (form.status === 'scheduled' && !form.scheduled_date) {
      setFormError('Indique a data prevista para a vacinação.')
      return
    }
    if (!Number.isInteger(birds) || birds < 0 || !Number.isFinite(dosage) || dosage < 0) {
      setFormError('A quantidade de aves e a dosagem não podem ser negativas.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/vaccination/${editingId}` : '/api/vaccination'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          facility_id: form.facility_id || null,
          vaccine_name: form.vaccine_name.trim(),
          vaccine_type: form.vaccine_type.trim() || null,
          status: form.status,
          scheduled_date: form.scheduled_date || null,
          application_date: form.application_date || null,
          application_method: form.application_method.trim() || null,
          birds_vaccinated: birds,
          dosage_volume_ml: dosage,
          reaction_observed: form.reaction_observed.trim() || null,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar a vacinação.')
      }

      invalidateClientData('/api/vaccination')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar vacinação.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/vaccination/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar registo de vacinação')
      invalidateClientData('/api/vaccination')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar vacinação.')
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
      const haystack = [
        record.vaccine_name,
        record.vaccine_type,
        record.batch_code,
        record.facility_name,
        record.application_method,
        record.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [records, search, statusFilter, batchFilter])

  const stats = useMemo(() => {
    let applied = 0
    let scheduled = 0
    let birdsTotal = 0
    for (const r of records) {
      if (r.status === 'applied') {
        applied += 1
        birdsTotal += Number(r.birds_vaccinated || 0)
      } else if (r.status === 'scheduled') {
        scheduled += 1
      }
    }
    return {
      total: records.length,
      applied,
      scheduled,
      birdsTotal,
    }
  }, [records])

  const columns = [
    {
      key: 'application_date',
      label: 'Data',
      render: (_value: string | null, row: VaccinationRecord) => {
        const raw = row.application_date || row.scheduled_date
        if (!raw) return '—'
        const formatted = new Date(`${raw.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ')
        return row.status === 'scheduled' && !row.application_date ? `Prev. ${formatted}` : formatted
      },
    },
    {
      key: 'vaccine_name',
      label: 'Vacina',
      render: (value: string, row: VaccinationRecord) => (
        <div>
          <p className="font-semibold text-[#292F29]">{value}</p>
          {row.vaccine_type && <p className="text-xs text-[#737B72]">{row.vaccine_type}</p>}
        </div>
      ),
    },
    {
      key: 'batch_code',
      label: 'Lote / Galpão',
      render: (value: string | null, row: VaccinationRecord) => (
        <div>
          <p className="font-medium text-[#292F29]">{value || 'Geral da exploração'}</p>
          {row.facility_name && <p className="text-xs text-[#737B72]">{row.facility_name}</p>}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: VaccinationStatus) => {
        const meta = STATUS_META[value] || STATUS_META.applied
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        )
      },
    },
    {
      key: 'application_method',
      label: 'Via & Dose',
      render: (value: string | null, row: VaccinationRecord) => (
        <div>
          <p>{value || '—'}</p>
          {Number(row.dosage_volume_ml || 0) > 0 && (
            <p className="text-xs text-[#737B72]">{row.dosage_volume_ml} ml</p>
          )}
        </div>
      ),
    },
    {
      key: 'birds_vaccinated',
      label: 'Aves vacinadas',
      render: (value: number | null) => Number(value || 0).toLocaleString('pt-MZ'),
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
            title="Vacinação"
            description="Registe aplicações vacinais, agende doses futuras e consulte o histórico vacinal por lote."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Nova vacinação
        </button>
      </div>

      {/* Navegação rápida para as restantes áreas do módulo de Sanidade */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Outras áreas de Sanidade:</span>
        <Link
          href="/modules/health/records"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Activity className="h-3.5 w-3.5 text-[#34472D]" />
          Registos de saúde
        </Link>
        <Link
          href="/modules/health/diseases"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Bug className="h-3.5 w-3.5 text-[#34472D]" />
          Doenças
        </Link>
        <Link
          href="/modules/health/medicines"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Thermometer className="h-3.5 w-3.5 text-[#34472D]" />
          Medicamentos
        </Link>
        <Link
          href="/modules/health/quarantine"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Timer className="h-3.5 w-3.5 text-[#34472D]" />
          Quarentena
        </Link>
      </div>

      {/* Resumo vacinal */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total no calendário</span>
            <Syringe className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Aplicadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.applied}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Agendadas</span>
            <CalendarClock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.scheduled}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Aves vacinadas</span>
            <Syringe className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.birdsTotal.toLocaleString('pt-MZ')}</p>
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
            placeholder="Pesquisar vacina, tipo, lote ou via..."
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
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.batch_code}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | VaccinationStatus)}
          aria-label="Filtrar por estado"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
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
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] transition-colors hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar vacinações anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Vacinação */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar registo de vacinação' : 'Nova vacinação / agendamento'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Registe aplicações concluídas ou agende doses futuras do plano vacinal.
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => {
                      const next = e.target.value as VaccinationStatus
                      const today = new Date().toISOString().slice(0, 10)
                      setForm((f) => ({
                        ...f,
                        status: next,
                        application_date: next === 'applied' && !f.application_date ? today : f.application_date,
                        scheduled_date: next === 'scheduled' && !f.scheduled_date ? today : f.scheduled_date,
                      }))
                    }}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Tipo / Doença alvo
                  <select
                    value={form.vaccine_type}
                    onChange={(e) => setForm((f) => ({ ...f, vaccine_type: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {VACCINE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Nome da vacina
                <input
                  type="text"
                  required
                  value={form.vaccine_name}
                  onChange={(e) => setForm((f) => ({ ...f, vaccine_name: e.target.value }))}
                  placeholder="Ex: La Sota, Gumboro D78, H120..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Lote associado
                  <select
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Sem lote específico (geral)</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.batch_code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Galpão
                  <select
                    value={form.facility_id}
                    onChange={(e) => setForm((f) => ({ ...f, facility_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Sem galpão específico</option>
                    {facilities.map((facility) => (
                      <option key={facility.id} value={facility.id}>
                        {facility.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Data agendada
                  <input
                    type="date"
                    required={form.status === 'scheduled'}
                    value={form.scheduled_date}
                    onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Data de aplicação
                  <input
                    type="date"
                    required={form.status === 'applied'}
                    value={form.application_date}
                    onChange={(e) => setForm((f) => ({ ...f, application_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Via de aplicação
                  <select
                    value={form.application_method}
                    onChange={(e) => setForm((f) => ({ ...f, application_method: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {APPLICATION_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Aves vacinadas
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.birds_vaccinated}
                    onChange={(e) => setForm((f) => ({ ...f, birds_vaccinated: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Dosagem (ml)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.dosage_volume_ml}
                    onChange={(e) => setForm((f) => ({ ...f, dosage_volume_ml: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Reação observada
                <input
                  type="text"
                  value={form.reaction_observed}
                  onChange={(e) => setForm((f) => ({ ...f, reaction_observed: e.target.value }))}
                  placeholder="Ex: Nenhuma reação adversa, ligeira sonolência..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Observações
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Lote da vacina, fabricante, responsável pela aplicação..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Guardar vacinação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar registo de vacinação"
        message="Tem certeza que deseja eliminar este registo de vacinação? Esta ação não pode ser desfeita."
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
