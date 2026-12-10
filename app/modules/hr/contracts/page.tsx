'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChevronLeft, FileText, Plus, Search, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type ContractStatus = 'active' | 'expired' | 'terminated' | 'draft'

interface ContractRecord {
  id: string
  employee_id: string
  employee_name?: string | null
  contract_type: string
  start_date: string
  end_date?: string | null
  contract_terms?: string | null
  status: ContractStatus
}

interface EmployeeOption {
  id: string
  employee_name: string
}

interface FormState {
  employee_id: string
  contract_type: string
  start_date: string
  end_date: string
  contract_terms: string
  status: ContractStatus
}

const STATUS_META: Record<ContractStatus, { label: string; badgeClass: string }> = {
  active: { label: 'Ativo', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  draft: { label: 'Rascunho', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  expired: { label: 'Expirado', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  terminated: { label: 'Rescindido', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
}

const CONTRACT_TYPES = ['Tempo indeterminado', 'Prazo determinado', 'Sazonal / Eventual', 'Estágio', 'Prestação de serviços']

function emptyForm(defaultEmpId = ''): FormState {
  return {
    employee_id: defaultEmpId,
    contract_type: 'Prazo determinado',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    contract_terms: '',
    status: 'active',
  }
}

export default function ContractsPage() {
  const [records, setRecords] = useState<ContractRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | ContractStatus>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(() => emptyForm())
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void loadAll()
  }, [])

  async function loadAll() {
    try {
      setLoading(true)
      setLoadError('')
      const [c, e] = await Promise.all([
        getClientJson<ContractRecord[]>('/api/contracts'),
        getClientJson<EmployeeOption[]>('/api/employees').catch(() => []),
      ])
      setRecords(Array.isArray(c) ? c : [])
      setEmployees(Array.isArray(e) ? e : [])
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Falha ao carregar contratos.')
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm(employees[0]?.id || ''))
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const rec = records.find((r) => r.id === id)
    if (!rec) return
    setEditingId(id)
    setForm({
      employee_id: rec.employee_id,
      contract_type: rec.contract_type || 'Prazo determinado',
      start_date: rec.start_date?.slice(0, 10) || '',
      end_date: rec.end_date?.slice(0, 10) || '',
      contract_terms: rec.contract_terms || '',
      status: (rec.status in STATUS_META ? rec.status : 'active') as ContractStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!form.employee_id) {
      setFormError('Selecione o funcionário.')
      return
    }
    try {
      setSaving(true)
      const url = editingId ? `/api/contracts/${editingId}` : '/api/contracts'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          contract_type: form.contract_type,
          start_date: form.start_date,
          end_date: form.end_date || null,
          contract_terms: form.contract_terms.trim() || null,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar contrato.')
      invalidateClientData('/api/contracts')
      setModalOpen(false)
      await loadAll()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar contrato.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/contracts/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar contrato.')
      invalidateClientData('/api/contracts')
      await loadAll()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar contrato.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!q) return true
      return [r.employee_name, r.contract_type, r.contract_terms].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [records, search, statusFilter])

  const columns = [
    { key: 'employee_name', label: 'Funcionário', render: (v: string | null) => <span className="font-semibold text-[#292F29]">{v || '—'}</span> },
    { key: 'contract_type', label: 'Tipo de contrato' },
    { key: 'start_date', label: 'Início', render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—') },
    { key: 'end_date', label: 'Término', render: (v: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : 'Indeterminado') },
    {
      key: 'status',
      label: 'Estado',
      render: (value: ContractStatus) => {
        const meta = STATUS_META[value] || STATUS_META.active
        return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>{meta.label}</span>
      },
    },
  ]

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/modules/hr" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
            <ChevronLeft className="h-4 w-4" />
            Voltar para Recursos humanos
          </Link>
          <PageHeader title="Contratos" description="Gerencie os contratos de trabalho, termos e prazos da equipa." />
        </div>
        <button type="button" onClick={openCreateModal} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto">
          <Plus className="h-4 w-4" />
          Novo contrato
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total de contratos</span>
            <FileText className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{records.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Contratos ativos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{records.filter((r) => r.status === 'active').length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar funcionário ou tipo de contrato..." className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | ContractStatus)} aria-label="Filtrar por estado" className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary">
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>}

      <CRUDTable columns={columns} data={filtered} onEdit={openEditModal} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <h2 className="text-lg font-bold text-[#292F29]">{editingId ? 'Editar contrato' : 'Novo contrato'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[#292F29]">
                Funcionário
                <select required value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                  <option value="">Selecione o funcionário…</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Tipo de contrato
                  <select value={form.contract_type} onChange={(e) => setForm((f) => ({ ...f, contract_type: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {CONTRACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Estado
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ContractStatus }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Data de início
                  <input type="date" required value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Data de término (opcional)
                  <input type="date" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Termos e observações
                <textarea rows={3} value={form.contract_terms} onChange={(e) => setForm((f) => ({ ...f, contract_terms: e.target.value }))} placeholder="Horário de trabalho, período experimental, benefícios..." className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>

              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E5E8E2] px-4 py-2.5 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar contrato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar contrato" message="Tem certeza que deseja eliminar este contrato?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
