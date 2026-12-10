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
  Sparkles,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type Urgency = 'low' | 'medium' | 'high' | 'critical'
type SuggestionStatus = 'pending' | 'applied' | 'dismissed'

interface SuggestionRecord {
  id: string
  suggestion_date: string
  suggestion_type: string
  description: string
  recommended_action?: string | null
  urgency: Urgency
  status: SuggestionStatus
}

interface FormState {
  suggestion_date: string
  suggestion_type: string
  description: string
  recommended_action: string
  urgency: Urgency
  status: SuggestionStatus
}

const URGENCY_META: Record<Urgency, { label: string; badgeClass: string }> = {
  low: { label: 'Baixa', badgeClass: 'bg-slate-50 text-slate-700 border-slate-200' },
  medium: { label: 'Média', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  high: { label: 'Alta', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  critical: { label: 'Crítica', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
}

const STATUS_META: Record<SuggestionStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  applied: { label: 'Aplicada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  dismissed: { label: 'Dispensada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

function emptyForm(): FormState {
  return {
    suggestion_date: new Date().toISOString().slice(0, 10),
    suggestion_type: 'Ajuste operacional',
    description: '',
    recommended_action: '',
    urgency: 'medium',
    status: 'pending',
  }
}

export default function SuggestionsPage() {
  const [records, setRecords] = useState<SuggestionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [infoBanner, setInfoBanner] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | Urgency>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | SuggestionStatus>('all')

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
      const data: unknown = await getClientJson(pagedEndpoint('/api/suggestions', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar as sugestões.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  async function handleAnalyzeFarm() {
    try {
      setAnalyzing(true)
      setInfoBanner('')
      setLoadError('')
      const response = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'analyze' }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao analisar dados da exploração.')
      invalidateClientData('/api/suggestions')
      await fetchRecords()
      setInfoBanner(
        payload.created > 0
          ? `Foram geradas ${payload.created} nova(s) sugestão(ões) com base nos alertas, desvios e stock atuais.`
          : payload.message || 'Nenhuma nova sugestão pendente detetada.'
      )
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Erro ao analisar dados.')
    } finally {
      setAnalyzing(false)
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
      suggestion_date: record.suggestion_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      suggestion_type: record.suggestion_type || 'Ajuste operacional',
      description: record.description || '',
      recommended_action: record.recommended_action || '',
      urgency: (record.urgency in URGENCY_META ? record.urgency : 'medium') as Urgency,
      status: (record.status in STATUS_META ? record.status : 'pending') as SuggestionStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!form.description.trim()) {
      setFormError('Indique a descrição da sugestão.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/suggestions/${editingId}` : '/api/suggestions'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          suggestion_date: form.suggestion_date,
          suggestion_type: form.suggestion_type.trim() || 'Ajuste operacional',
          description: form.description.trim(),
          recommended_action: form.recommended_action.trim() || null,
          urgency: form.urgency,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar a sugestão.')

      invalidateClientData('/api/suggestions')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar sugestão.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/suggestions/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar sugestão.')
      invalidateClientData('/api/suggestions')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar sugestão.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (urgencyFilter !== 'all' && record.urgency !== urgencyFilter) return false
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (!q) return true
      return [record.suggestion_type, record.description, record.recommended_action]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, urgencyFilter, statusFilter])

  const stats = useMemo(() => {
    let pending = 0
    let applied = 0
    for (const r of records) {
      if (r.status === 'pending') pending += 1
      else if (r.status === 'applied') applied += 1
    }
    return { total: records.length, pending, applied }
  }, [records])

  const columns = [
    {
      key: 'suggestion_date',
      label: 'Data',
      render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'description',
      label: 'Sugestão',
      render: (value: string, row: SuggestionRecord) => (
        <div>
          <p className="font-semibold text-[#292F29]">{value}</p>
          {row.recommended_action && <p className="line-clamp-2 text-xs text-[#737B72]">{row.recommended_action}</p>}
        </div>
      ),
    },
    { key: 'suggestion_type', label: 'Área' },
    {
      key: 'urgency',
      label: 'Urgência',
      render: (value: Urgency) => {
        const meta = URGENCY_META[value] || URGENCY_META.medium
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        )
      },
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: SuggestionStatus) => {
        const meta = STATUS_META[value] || STATUS_META.pending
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
            title="Sugestões de ajuste"
            description="Recomendações operacionais baseadas nos alertas, desvios técnicos e níveis de stock da exploração."
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleAnalyzeFarm()}
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 text-[#34472D]" />
            {analyzing ? 'A analisar…' : 'Analisar dados'}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            Nova sugestão
          </button>
        </div>
      </div>

      {/* Navegação rápida */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Outras áreas de Alertas:</span>
        <Link href="/modules/alerts/critical" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <BellRing className="h-3.5 w-3.5 text-[#34472D]" />
          Alertas críticos
        </Link>
        <Link href="/modules/alerts/deviations" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <AlertTriangle className="h-3.5 w-3.5 text-[#34472D]" />
          Desvios técnicos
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
            <span>Total de sugestões</span>
            <Lightbulb className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Pendentes</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.pending}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Aplicadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.applied}</p>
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
            placeholder="Pesquisar sugestão ou ação..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value as 'all' | Urgency)}
          aria-label="Filtrar por urgência"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todas as urgências</option>
          {Object.entries(URGENCY_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | SuggestionStatus)}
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

      {infoBanner && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {infoBanner}
        </div>
      )}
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
            {loadingMore ? 'A carregar…' : 'Carregar mais sugestões'}
          </button>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar sugestão de ajuste' : 'Nova sugestão de ajuste'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Documente recomendações práticas e acompanhe a sua aplicação.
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
                    value={form.suggestion_date}
                    onChange={(e) => setForm((f) => ({ ...f, suggestion_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Urgência
                  <select
                    value={form.urgency}
                    onChange={(e) => setForm((f) => ({ ...f, urgency: e.target.value as Urgency }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(URGENCY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as SuggestionStatus }))}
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
                Área / Tipo
                <input
                  type="text"
                  value={form.suggestion_type}
                  onChange={(e) => setForm((f) => ({ ...f, suggestion_type: e.target.value }))}
                  placeholder="Ex: Ambiência, Nutrição, Sanidade..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Descrição da sugestão
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Ex: Reduzir densidade ou aumentar ventilação no Galpão 1"
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Ação recomendada
                <textarea
                  rows={3}
                  value={form.recommended_action}
                  onChange={(e) => setForm((f) => ({ ...f, recommended_action: e.target.value }))}
                  placeholder="Passos práticos para executar a melhoria..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Guardar sugestão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar sugestão"
        message="Tem certeza que deseja eliminar esta sugestão?"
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
