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
  ShieldAlert,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type AlertType = 'critical' | 'warning' | 'info'
type AlertStatus = 'active' | 'acknowledged' | 'resolved'

interface AlertRecord {
  id: string
  alert_type: AlertType
  alert_title: string
  alert_message?: string | null
  status: AlertStatus
  created_at: string
}

interface FormState {
  alert_type: AlertType
  alert_title: string
  alert_message: string
  status: AlertStatus
}

const TYPE_META: Record<AlertType, { label: string; badgeClass: string }> = {
  critical: { label: 'Crítico', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  warning: { label: 'Aviso', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  info: { label: 'Informativo', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
}

const STATUS_META: Record<AlertStatus, { label: string; badgeClass: string }> = {
  active: { label: 'Ativo', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  acknowledged: { label: 'Em análise', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  resolved: { label: 'Resolvido', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

function emptyForm(): FormState {
  return {
    alert_type: 'critical',
    alert_title: '',
    alert_message: '',
    status: 'active',
  }
}

export default function CriticalAlertsPage() {
  const [records, setRecords] = useState<AlertRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | AlertType>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all')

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
      const data: unknown = await getClientJson(pagedEndpoint('/api/alerts', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os alertas.')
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
      alert_type: (record.alert_type in TYPE_META ? record.alert_type : 'critical') as AlertType,
      alert_title: record.alert_title || '',
      alert_message: record.alert_message || '',
      status: (record.status in STATUS_META ? record.status : 'active') as AlertStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (!form.alert_title.trim()) {
      setFormError('Indique o título do alerta.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/alerts/${editingId}` : '/api/alerts'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alert_type: form.alert_type,
          alert_title: form.alert_title.trim(),
          alert_message: form.alert_message.trim() || null,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o alerta.')
      }

      invalidateClientData('/api/alerts')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar alerta.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/alerts/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar alerta.')
      invalidateClientData('/api/alerts')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar alerta.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (typeFilter !== 'all' && record.alert_type !== typeFilter) return false
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (!q) return true
      return [record.alert_title, record.alert_message].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [records, search, typeFilter, statusFilter])

  const stats = useMemo(() => {
    let activeCritical = 0
    let activeTotal = 0
    let resolved = 0
    for (const r of records) {
      if (r.status === 'resolved') resolved += 1
      else {
        activeTotal += 1
        if (r.alert_type === 'critical') activeCritical += 1
      }
    }
    return { total: records.length, activeCritical, activeTotal, resolved }
  }, [records])

  const columns = [
    {
      key: 'created_at',
      label: 'Data',
      render: (v: string) => (v ? new Date(v).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'alert_title',
      label: 'Alerta',
      render: (value: string, row: AlertRecord) => (
        <div>
          <p className="font-semibold text-[#292F29]">{value}</p>
          {row.alert_message && <p className="line-clamp-2 text-xs text-[#737B72]">{row.alert_message}</p>}
        </div>
      ),
    },
    {
      key: 'alert_type',
      label: 'Prioridade',
      render: (value: AlertType) => {
        const meta = TYPE_META[value] || TYPE_META.info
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
      render: (value: AlertStatus) => {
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
            href="/modules/alerts"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Alertas
          </Link>
          <PageHeader
            title="Alertas críticos"
            description="Acompanhe ocorrências prioritárias, reconheça incidentes e registe a resolução."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo alerta
        </button>
      </div>

      {/* Navegação rápida */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Outras áreas de Alertas:</span>
        <Link href="/modules/alerts/deviations" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <AlertTriangle className="h-3.5 w-3.5 text-[#34472D]" />
          Desvios técnicos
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total de alertas</span>
            <BellRing className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Críticos ativos</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">{stats.activeCritical}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Pendentes</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.activeTotal}</p>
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
            placeholder="Pesquisar título ou descrição..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | AlertType)}
          aria-label="Filtrar por prioridade"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todas as prioridades</option>
          {Object.entries(TYPE_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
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
            {loadingMore ? 'A carregar…' : 'Carregar mais alertas'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Alerta */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Atualizar alerta' : 'Novo alerta operacional'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Registe ocorrências que exijam acompanhamento ou resposta imediata da equipa.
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
                  Prioridade
                  <select
                    value={form.alert_type}
                    onChange={(e) => setForm((f) => ({ ...f, alert_type: e.target.value as AlertType }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(TYPE_META).map(([k, m]) => (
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
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as AlertStatus }))}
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
                Título do alerta
                <input
                  type="text"
                  required
                  value={form.alert_title}
                  onChange={(e) => setForm((f) => ({ ...f, alert_title: e.target.value }))}
                  placeholder="Ex: Temperatura acima de 34 °C no Galpão 2"
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Descrição e detalhes
                <textarea
                  rows={3}
                  value={form.alert_message}
                  onChange={(e) => setForm((f) => ({ ...f, alert_message: e.target.value }))}
                  placeholder="Descreva o impacto observado, lote afetado e medidas tomadas..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Criar alerta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar alerta"
        message="Tem certeza que deseja eliminar este alerta? Esta ação não pode ser desfeita."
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
