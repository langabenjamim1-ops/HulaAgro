'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Plus, Search, UserCheck, Users, Wallet, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type EmploymentStatus = 'active' | 'on_leave' | 'inactive' | 'terminated'

interface Employee {
  id: string
  employee_name: string
  employee_id?: string | null
  position?: string | null
  hire_date?: string | null
  phone?: string | null
  email?: string | null
  salary_base?: number | null
  currency?: string | null
  employment_status: EmploymentStatus
}

interface FormState {
  employee_name: string
  employee_id: string
  position: string
  hire_date: string
  phone: string
  email: string
  salary_base: string
  employment_status: EmploymentStatus
}

const STATUS_META: Record<EmploymentStatus, { label: string; badgeClass: string }> = {
  active: { label: 'Ativo', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  on_leave: { label: 'De licença / férias', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  inactive: { label: 'Inativo', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  terminated: { label: 'Desligado', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
}

const POSITIONS = [
  'Tratador / Avicultor',
  'Encarregado de Galpão',
  'Médico Veterinário',
  'Técnico Agropecuário',
  'Motorista / Entregas',
  'Guarda / Segurança',
  'Gestor de Exploração',
  'Administrativo',
]

function emptyForm(): FormState {
  return {
    employee_name: '',
    employee_id: '',
    position: 'Tratador / Avicultor',
    hire_date: new Date().toISOString().slice(0, 10),
    phone: '',
    email: '',
    salary_base: '',
    employment_status: 'active',
  }
}

export default function EmployeesPage() {
  const [records, setRecords] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | EmploymentStatus>('all')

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
      const data: unknown = await getClientJson(pagedEndpoint('/api/employees', offset))
      if (Array.isArray(data)) {
        setRecords((c) => (append ? [...c, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os funcionários.')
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
    const rec = records.find((r) => r.id === id)
    if (!rec) return
    setEditingId(id)
    setForm({
      employee_name: rec.employee_name || '',
      employee_id: rec.employee_id || '',
      position: rec.position || '',
      hire_date: rec.hire_date?.slice(0, 10) || '',
      phone: rec.phone || '',
      email: rec.email || '',
      salary_base: rec.salary_base != null ? String(rec.salary_base) : '',
      employment_status: (rec.employment_status in STATUS_META ? rec.employment_status : 'active') as EmploymentStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const salary = form.salary_base.trim() ? Number(form.salary_base) : 0
    if (!form.employee_name.trim()) {
      setFormError('Indique o nome do funcionário.')
      return
    }
    if (!Number.isFinite(salary) || salary < 0) {
      setFormError('O salário base não pode ser negativo.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/employees/${editingId}` : '/api/employees'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_name: form.employee_name.trim(),
          employee_id: form.employee_id.trim() || null,
          position: form.position.trim() || null,
          hire_date: form.hire_date || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          salary_base: salary,
          currency: 'MZN',
          employment_status: form.employment_status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar funcionário.')
      invalidateClientData('/api/employees')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar funcionário.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/employees/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar funcionário.')
      invalidateClientData('/api/employees')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar funcionário.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.employment_status !== statusFilter) return false
      if (!q) return true
      return [r.employee_name, r.employee_id, r.position, r.phone, r.email]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, statusFilter])

  const stats = useMemo(() => {
    let active = 0
    let payrollBase = 0
    for (const r of records) {
      if (r.employment_status === 'active') {
        active += 1
        payrollBase += Number(r.salary_base || 0)
      }
    }
    return { total: records.length, active, payrollBase }
  }, [records])

  const columns = [
    {
      key: 'employee_name',
      label: 'Funcionário',
      render: (value: string, row: Employee) => (
        <div>
          <p className="font-semibold text-[#292F29]">{value}</p>
          {row.employee_id && <p className="text-xs text-[#737B72]">Cód.: {row.employee_id}</p>}
        </div>
      ),
    },
    { key: 'position', label: 'Cargo / Função' },
    {
      key: 'phone',
      label: 'Contacto',
      render: (v: string | null, row: Employee) => (
        <div className="text-xs">
          <p>{v || '—'}</p>
          {row.email && <p className="text-[#737B72]">{row.email}</p>}
        </div>
      ),
    },
    {
      key: 'salary_base',
      label: 'Salário base',
      render: (v: number | null, row: Employee) =>
        `${row.currency || 'MZN'} ${Number(v || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
    {
      key: 'employment_status',
      label: 'Estado',
      render: (value: EmploymentStatus) => {
        const meta = STATUS_META[value] || STATUS_META.active
        return (
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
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
          <Link href="/modules/hr" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
            <ChevronLeft className="h-4 w-4" />
            Voltar para Recursos humanos
          </Link>
          <PageHeader title="Funcionários" description="Registe e acompanhe os colaboradores da exploração." />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo funcionário
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total na equipa</span>
            <Users className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Ativos</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.active}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Massa salarial base</span>
            <Wallet className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-xl font-bold text-[#292F29]">
            MZN {stats.payrollBase.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome, código, cargo ou contacto..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | EmploymentStatus)}
          aria-label="Filtrar por estado"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary"
        >
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>}

      <CRUDTable columns={columns} data={filteredRecords} onEdit={openEditModal} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {hasMore && (
        <div className="flex justify-center">
          <button type="button" onClick={() => void fetchRecords(records.length, true)} disabled={loadingMore} className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60">
            {loadingMore ? 'A carregar…' : 'Carregar mais funcionários'}
          </button>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">{editingId ? 'Editar funcionário' : 'Novo funcionário'}</h2>
                <p className="mt-0.5 text-xs text-[#737B72]">Dados do colaborador para contratos, folha salarial e férias.</p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar janela" className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29] sm:col-span-2">
                  Nome completo
                  <input type="text" required value={form.employee_name} onChange={(e) => setForm((f) => ({ ...f, employee_name: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Código (opcional)
                  <input type="text" value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))} placeholder="Ex: EMP-01" className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Cargo / Função
                  <input type="text" list="hr-positions-list" value={form.position} onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                  <datalist id="hr-positions-list">
                    {POSITIONS.map((p) => <option key={p} value={p} />)}
                  </datalist>
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Estado laboral
                  <select value={form.employment_status} onChange={(e) => setForm((f) => ({ ...f, employment_status: e.target.value as EmploymentStatus }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Data de admissão
                  <input type="date" value={form.hire_date} onChange={(e) => setForm((f) => ({ ...f, hire_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Salário base (MZN)
                  <input type="number" min={0} step="0.01" value={form.salary_base} onChange={(e) => setForm((f) => ({ ...f, salary_base: e.target.value }))} placeholder="0.00" className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#292F29]">
                  Telefone
                  <input type="text" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+258 ..." className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Email (opcional)
                <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>

              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E5E8E2] px-4 py-2.5 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar funcionário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar funcionário" message="Tem certeza que deseja eliminar este funcionário?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
