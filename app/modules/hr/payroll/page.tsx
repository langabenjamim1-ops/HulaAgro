'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChevronLeft, Clock3, Plus, Search, Wallet, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type PayrollStatus = 'pending' | 'paid' | 'cancelled'

interface PayrollRecord {
  id: string
  employee_id: string
  employee_name?: string | null
  pay_period_start: string
  pay_period_end: string
  base_salary: number
  bonuses: number
  deductions: number
  net_salary: number
  currency?: string | null
  payment_date?: string | null
  status: PayrollStatus
}

interface EmployeeOption {
  id: string
  employee_name: string
  salary_base?: number | null
}

interface FormState {
  employee_id: string
  pay_period_start: string
  pay_period_end: string
  base_salary: string
  bonuses: string
  deductions: string
  payment_date: string
  status: PayrollStatus
  record_in_costs: boolean
}

const STATUS_META: Record<PayrollStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  paid: { label: 'Pago', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelado', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

function emptyForm(emp?: EmployeeOption): FormState {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10)
  return {
    employee_id: emp?.id || '',
    pay_period_start: start,
    pay_period_end: end,
    base_salary: emp?.salary_base != null ? String(emp.salary_base) : '0',
    bonuses: '0',
    deductions: '0',
    payment_date: '',
    status: 'pending',
    record_in_costs: false,
  }
}

function formatMoney(v: number, currency = 'MZN') {
  return `${currency} ${Number(v || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function PayrollPage() {
  const [records, setRecords] = useState<PayrollRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PayrollStatus>('all')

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
      const [p, e] = await Promise.all([
        getClientJson<PayrollRecord[]>('/api/payroll'),
        getClientJson<EmployeeOption[]>('/api/employees').catch(() => []),
      ])
      setRecords(Array.isArray(p) ? p : [])
      setEmployees(Array.isArray(e) ? e : [])
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Falha ao carregar folha salarial.')
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm(employees[0]))
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const rec = records.find((r) => r.id === id)
    if (!rec) return
    setEditingId(id)
    setForm({
      employee_id: rec.employee_id,
      pay_period_start: rec.pay_period_start?.slice(0, 10) || '',
      pay_period_end: rec.pay_period_end?.slice(0, 10) || '',
      base_salary: String(rec.base_salary ?? 0),
      bonuses: String(rec.bonuses ?? 0),
      deductions: String(rec.deductions ?? 0),
      payment_date: rec.payment_date?.slice(0, 10) || '',
      status: (rec.status in STATUS_META ? rec.status : 'pending') as PayrollStatus,
      record_in_costs: false,
    })
    setFormError('')
    setModalOpen(true)
  }

  const netPreview = useMemo(() => {
    const base = Number(form.base_salary || 0)
    const bonus = Number(form.bonuses || 0)
    const ded = Number(form.deductions || 0)
    if (!Number.isFinite(base) || !Number.isFinite(bonus) || !Number.isFinite(ded)) return 0
    return Math.round((base + bonus - ded) * 100) / 100
  }, [form.base_salary, form.bonuses, form.deductions])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!form.employee_id) {
      setFormError('Selecione o funcionário.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/payroll/${editingId}` : '/api/payroll'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          pay_period_start: form.pay_period_start,
          pay_period_end: form.pay_period_end,
          base_salary: Number(form.base_salary || 0),
          bonuses: Number(form.bonuses || 0),
          deductions: Number(form.deductions || 0),
          payment_date: form.payment_date || null,
          status: form.status,
          currency: 'MZN',
          record_in_costs: !editingId && form.record_in_costs,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar pagamento.')

      invalidateClientData('/api/payroll')
      if (!editingId && form.record_in_costs) invalidateClientData('/api/costs')
      setModalOpen(false)
      await loadAll()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar pagamento.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/payroll/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar registo salarial.')
      invalidateClientData('/api/payroll')
      await loadAll()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar registo.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!q) return true
      return (r.employee_name || '').toLowerCase().includes(q)
    })
  }, [records, search, statusFilter])

  const stats = useMemo(() => {
    let totalPaid = 0
    let totalPending = 0
    for (const r of records) {
      if (r.status === 'paid') totalPaid += Number(r.net_salary || 0)
      else if (r.status === 'pending') totalPending += Number(r.net_salary || 0)
    }
    return { count: records.length, totalPaid, totalPending }
  }, [records])

  const columns = [
    { key: 'employee_name', label: 'Funcionário', render: (v: string | null) => <span className="font-semibold text-[#3A4256]">{v || '—'}</span> },
    {
      key: 'pay_period_start',
      label: 'Período',
      render: (v: string, row: PayrollRecord) =>
        `${v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'} → ${row.pay_period_end ? new Date(`${row.pay_period_end.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'}`,
    },
    { key: 'base_salary', label: 'Base', render: (v: number, row: PayrollRecord) => formatMoney(v, row.currency || 'MZN') },
    { key: 'net_salary', label: 'Líquido', render: (v: number, row: PayrollRecord) => <strong className="text-[#3A4256]">{formatMoney(v, row.currency || 'MZN')}</strong> },
    {
      key: 'status',
      label: 'Estado',
      render: (value: PayrollStatus) => {
        const meta = STATUS_META[value] || STATUS_META.pending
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
          <PageHeader title="Folha salarial" description="Calcule pagamentos, bónus, descontos e acompanhe o estado salarial da equipa." />
        </div>
        <button type="button" onClick={openCreateModal} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto">
          <Plus className="h-4 w-4" />
          Novo pagamento
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Lançamentos</span>
            <Wallet className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.count}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Total pago</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-emerald-700">{formatMoney(stats.totalPaid)}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Pendente de pagamento</span>
            <Clock3 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-amber-700">{formatMoney(stats.totalPending)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar funcionário..." className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | PayrollStatus)} aria-label="Filtrar por estado" className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary">
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>}

      <CRUDTable columns={columns} data={filtered} onEdit={openEditModal} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <h2 className="text-lg font-bold text-[#3A4256]">{editingId ? 'Editar pagamento' : 'Novo pagamento salarial'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#6B7488] hover:bg-[#F4F7FE]"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Funcionário
                  <select
                    required
                    value={form.employee_id}
                    onChange={(e) => {
                      const emp = employees.find((item) => item.id === e.target.value)
                      setForm((f) => ({
                        ...f,
                        employee_id: e.target.value,
                        base_salary: !editingId && emp?.salary_base != null ? String(emp.salary_base) : f.base_salary,
                      }))
                    }}
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary"
                  >
                    <option value="">Selecione o funcionário…</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as PayrollStatus }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Início do período
                  <input type="date" required value={form.pay_period_start} onChange={(e) => setForm((f) => ({ ...f, pay_period_start: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Fim do período
                  <input type="date" required value={form.pay_period_end} onChange={(e) => setForm((f) => ({ ...f, pay_period_end: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Data de pagamento
                  <input type="date" value={form.payment_date} onChange={(e) => setForm((f) => ({ ...f, payment_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Salário base
                  <input type="number" min={0} step="0.01" required value={form.base_salary} onChange={(e) => setForm((f) => ({ ...f, base_salary: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Bónus
                  <input type="number" min={0} step="0.01" value={form.bonuses} onChange={(e) => setForm((f) => ({ ...f, bonuses: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Descontos
                  <input type="number" min={0} step="0.01" value={form.deductions} onChange={(e) => setForm((f) => ({ ...f, deductions: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <div className="flex flex-col justify-end">
                  <span className="text-xs font-medium text-[#6B7488]">Líquido</span>
                  <div className="mt-1 rounded-xl border border-[#E3E9F5] bg-[#F8FAFF] px-3 py-2 text-sm font-bold text-[#3A4256]">{formatMoney(netPreview)}</div>
                </div>
              </div>

              {!editingId && (
                <label className="flex items-center gap-2 rounded-xl border border-[#E3E9F5] bg-[#F8FAFF] p-3 text-sm font-medium text-[#3A4256]">
                  <input type="checkbox" checked={form.record_in_costs} onChange={(e) => setForm((f) => ({ ...f, record_in_costs: e.target.checked }))} className="h-4 w-4 rounded border-[#D5DDEE]" />
                  Lançar automaticamente também em Custos (Mão de Obra)
                </label>
              )}

              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar pagamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar pagamento" message="Tem certeza que deseja eliminar este registo salarial?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
