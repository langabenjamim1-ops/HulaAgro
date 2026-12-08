'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, CheckCircle2, ChevronLeft, Clock3, Plus, Search, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'

type VacationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

interface Vacation {
  id: string
  employee_id: string
  employee_name?: string | null
  start_date: string
  end_date: string
  days_taken: number | null
  notes?: string | null
  status: VacationStatus
}

interface EmployeeOption {
  id: string
  employee_name: string
}

const STATUS_META: Record<VacationStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Aprovada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Recusada', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  cancelled: { label: 'Cancelada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const emptyForm = { employee_id: '', start_date: '', end_date: '', days_taken: '', status: 'pending' as VacationStatus, notes: '' }

export default function VacationPage() {
  const [vacations, setVacations] = useState<Vacation[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VacationStatus>('all')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [vacationResponse, employeeResponse] = await Promise.all([
        fetch('/api/vacation', { cache: 'no-store' }),
        fetch('/api/employees', { cache: 'no-store' }),
      ])
      if (!vacationResponse.ok) throw new Error('Não foi possível carregar os pedidos de férias.')
      const [vacationData, employeeData] = await Promise.all([
        vacationResponse.json(),
        employeeResponse.ok ? employeeResponse.json() : [],
      ])
      setVacations(Array.isArray(vacationData) ? vacationData : [])
      setEmployees(Array.isArray(employeeData) ? employeeData : [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Erro ao carregar dados.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  function startCreate() {
    setEditing(null)
    setForm({ ...emptyForm, employee_id: employees[0]?.id || '' })
    setError('')
    setIsOpen(true)
  }

  function startEdit(id: string) {
    const item = vacations.find((v) => v.id === id)
    if (!item) return
    setEditing(id)
    setForm({
      employee_id: item.employee_id,
      start_date: item.start_date?.slice(0, 10) || '',
      end_date: item.end_date?.slice(0, 10) || '',
      days_taken: String(item.days_taken ?? ''),
      status: (item.status in STATUS_META ? item.status : 'pending') as VacationStatus,
      notes: item.notes || '',
    })
    setError('')
    setIsOpen(true)
  }

  async function saveVacation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!form.employee_id) {
      setError('Selecione o funcionário.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch(editing ? `/api/vacation/${editing}` : '/api/vacation', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          start_date: form.start_date,
          end_date: form.end_date,
          days_taken: form.days_taken ? Number(form.days_taken) : null,
          status: form.status,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar o pedido de férias.')
      setIsOpen(false)
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Erro ao guardar pedido.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/vacation/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar pedido.')
      setDeleteId(null)
      await loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao eliminar.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vacations.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false
      if (!q) return true
      return [v.employee_name, v.notes].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [vacations, search, statusFilter])

  const columns = [
    { key: 'employee_name', label: 'Funcionário', render: (v: string | null) => <span className="font-semibold text-[#3A4256]">{v || '—'}</span> },
    { key: 'start_date', label: 'Início', render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—') },
    { key: 'end_date', label: 'Fim', render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—') },
    { key: 'days_taken', label: 'Dias', render: (v: number | null) => (v != null ? `${v} dia(s)` : '—') },
    {
      key: 'status',
      label: 'Estado',
      render: (value: VacationStatus) => {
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
          <PageHeader title="Férias e ausências" description="Registe pedidos de férias, ausências justificadas e acompanhe aprovações." />
        </div>
        <button type="button" onClick={startCreate} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto">
          <Plus className="h-4 w-4" />
          Novo pedido
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Total de pedidos</span>
            <CalendarDays className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{vacations.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Pendentes</span>
            <Clock3 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{vacations.filter((v) => v.status === 'pending').length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Aprovadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{vacations.filter((v) => v.status === 'approved').length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar funcionário ou notas..." className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | VacationStatus)} aria-label="Filtrar por estado" className="w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm text-[#3A4256] outline-none focus:border-primary">
          <option value="all">Todos os estados</option>
          {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
      </div>

      <CRUDTable columns={columns} data={filtered} onEdit={startEdit} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <h2 className="text-lg font-bold text-[#3A4256]">{editing ? 'Editar pedido de férias' : 'Novo pedido de férias'}</h2>
              <button type="button" onClick={() => setIsOpen(false)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#6B7488] hover:bg-[#F4F7FE]"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={saveVacation} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Funcionário
                  <select required value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    <option value="">Selecione o funcionário…</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as VacationStatus }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Data de início
                  <input type="date" required value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Data de fim
                  <input type="date" required value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Dias (opcional)
                  <input type="number" min={1} value={form.days_taken} onChange={(e) => setForm((f) => ({ ...f, days_taken: e.target.value }))} placeholder="Auto" className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>
              <label className="block text-sm font-medium text-[#3A4256]">
                Observações
                <textarea rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setIsOpen(false)} className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
                  {saving ? 'A guardar…' : editing ? 'Guardar alterações' : 'Registar pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar pedido de férias" message="Tem certeza que deseja eliminar este pedido?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={confirmDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
