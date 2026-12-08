'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  History,
  Lightbulb,
  Plus,
  Search,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type DecisionStatus = 'planned' | 'implemented' | 'evaluated'

interface DecisionRecord {
  id: string
  decision_date: string
  decision_type: string
  description: string
  reason?: string | null
  implemented_by?: string | null
  result?: string | null
  status: DecisionStatus
}

interface FormState {
  decision_date: string
  decision_type: string
  description: string
  reason: string
  implemented_by: string
  result: string
  status: DecisionStatus
}

const STATUS_META: Record<DecisionStatus, { label: string; badgeClass: string }> = {
  planned: { label: 'Planeada', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  implemented: { label: 'Implementada', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  evaluated: { label: 'Avaliada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

function emptyForm(): FormState {
  return {
    decision_date: new Date().toISOString().slice(0, 10),
    decision_type: 'Ajuste operacional',
    description: '',
    reason: '',
    implemented_by: '',
    result: '',
    status: 'implemented',
  }
}

export default function DecisionsPage() {
  const [records, setRecords] = useState<DecisionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | DecisionStatus>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void fetchRecords()
  }, [])

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/decisions', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar o histórico de decisões.')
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
      decision_date: record.decision_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      decision_type: record.decision_type || 'Ajuste operacional',
      description: record.description || '',
      reason: record.reason || '',
      implemented_by: record.implemented_by || '',
      result: record.result || '',
      status: (record.status in STATUS_META ? record.status : 'implemented') as DecisionStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!form.description.trim()) {
      setFormError('Indique a descrição da decisão tomada.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/decisions/${editingId}` : '/api/decisions'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision_date: form.decision_date,
          decision_type: form.decision_type.trim() || 'Ajuste operacional',
          description: form.description.trim(),
          reason: form.reason.trim() || null,
          implemented_by: form.implemented_by.trim() || null,
          result: form.result.trim() || null,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar a decisão.')

      invalidateClientData('/api/decisions')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar decisão.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/decisions/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar decisão.')
      invalidateClientData('/api/decisions')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar decisão.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (!q) return true
      return [
        record.decision_type,
        record.description,
        record.reason,
        record.implemented_by,
        record.result,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, statusFilter])

  const stats = useMemo(() => {
    let implemented = 0
    let evaluated = 0
    for (const r of records) {
      if (r.status === 'implemented') implemented += 1
      else if (r.status === 'evaluated') evaluated += 1
    }
    return { total: records.length, implemented, evaluated }
  }, [records])

  const columns = [
    {
      key: 'decision_date',
      label: 'Data',
      render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'description',
      label: 'Decisão',
      render: (value: string, row: DecisionRecord) => (
        <div>
          <p className="font-semibold text-[#3A4256]">{value}</p>
          {row.reason && <p className="line-clamp-2 text-xs text-[#6B7488]">Motivo: {row.reason}</p>}
        </div>
      ),
    },
    { key: 'decision_type', label: 'Tipo' },
    { key: 'implemented_by', label: 'Responsável' },
    { key: 'result', label: 'Resultado observado' },
    {
      key: 'status',
      label: 'Estado',
      render: (value: DecisionStatus) => {
        const meta = STATUS_META[value] || STATUS_META.implemented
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
            title="Histórico de decisões"
            description="Registe decisões técnicas tomadas pela equipa, responsáveis e resultados observados."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Registar decisão
        </button>
      </div>

      {/* Navegação rápida */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Outras áreas de Alertas:</span>
        <Link href="/modules/alerts/critical" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <BellRing className="h-3.5 w-3.5 text-[#2FB394]" />
          Alertas críticos
        </Link>
        <Link href="/modules/alerts/deviations" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <AlertTriangle className="h-3.5 w-3.5 text-[#2FB394]" />
          Desvios técnicos
        </Link>
        <Link href="/modules/alerts/suggestions" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Lightbulb className="h-3.5 w-3.5 text-[#2FB394]" />
          Sugestões de ajuste
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Decisões registadas</span>
            <History className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Implementadas</span>
            <ClipboardCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-700">{stats.implemented}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Avaliadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.evaluated}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar decisão, responsável ou resultado..."
            className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | DecisionStatus)}
          aria-label="Filtrar por estado"
          className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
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
            className="rounded-xl border border-[#E3E9F5] bg-white px-5 py-2 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar mais decisões'}
          </button>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#3A4256]">
                  {editingId ? 'Editar decisão' : 'Registar decisão técnica'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7488]">
                  Mantenha a rastreabilidade das decisões tomadas e dos respetivos resultados.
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
                  Data
                  <input
                    type="date"
                    required
                    value={form.decision_date}
                    onChange={(e) => setForm((f) => ({ ...f, decision_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as DecisionStatus }))}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(STATUS_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Tipo de decisão
                  <input
                    type="text"
                    value={form.decision_type}
                    onChange={(e) => setForm((f) => ({ ...f, decision_type: e.target.value }))}
                    placeholder="Ex: Sanidade, Ambiência, Nutrição..."
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Responsável
                  <input
                    type="text"
                    value={form.implemented_by}
                    onChange={(e) => setForm((f) => ({ ...f, implemented_by: e.target.value }))}
                    placeholder="Ex: Dr. João / Encarregado"
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Descrição da decisão
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Ex: Alteração do programa de iluminação no Galpão 2"
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#3A4256]">
                Motivo / Justificação
                <textarea
                  rows={2}
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Contexto ou desvio que motivou a decisão..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#3A4256]">
                Resultado observado
                <textarea
                  rows={2}
                  value={form.result}
                  onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
                  placeholder="Impacto na mortalidade, postura, temperatura ou consumo..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar decisão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar decisão"
        message="Tem certeza que deseja eliminar este registo do histórico de decisões?"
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
