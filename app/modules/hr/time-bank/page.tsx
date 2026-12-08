'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Clock3, MinusCircle, Plus, PlusCircle, Search, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type EntryType = 'credit' | 'debit'
type EntryStatus = 'pending' | 'approved' | 'rejected'

interface TimeBankRecord {
  id: string
  employee_id: string
  employee_name?: string | null
  record_date: string
  entry_type: EntryType
  hours: number
  reason?: string | null
  status: EntryStatus
  notes?: string | null
}

interface EmployeeOption {
  id: string
  employee_name: string
}

interface FormState {
  employee_id: string
  record_date: string
  entry_type: EntryType
  hours: string
  reason: string
  status: EntryStatus
  notes: string
}

const STATUS_META: Record<EntryStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Aprovado', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Recusado', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
}

function emptyForm(defaultEmpId = ''): FormState {
  return {
    employee_id: defaultEmpId,
    record_date: new Date().toISOString().slice(0, 10),
    entry_type: 'credit',
    hours: '1',
    reason: '',
    status: 'approved',
    notes: '',
  }
}

export default function TimeBankPage() {
  const [records, setRecords] = useState<TimeBankRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')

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
      const [tb, em] = await Promise.all([
        getClientJson<TimeBankRecord[]>('/api/hr/time-bank'),
        getClientJson<EmployeeOption[]>('/api/employees').catch(() => []),
      ])
      setRecords(Array.isArray(tb) ? tb : [])
      setEmployees(Array.isArray(em) ? em : [])
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Falha ao carregar banco de horas.')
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
      record_date: rec.record_date?.slice(0, 10) || '',
      entry_type: rec.entry_type === 'debit' ? 'debit' : 'credit',
      hours: String(rec.hours ?? 1),
      reason: rec.reason || '',
      status: (rec.status in STATUS_META ? rec.status : 'approved') as EntryStatus,
      notes: rec.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const hours = Number(form.hours)
    if (!form.employee_id) {
      setFormError('Selecione o funcionário.')
      return
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setFormError('Indique um número de horas maior que 0.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/hr/time-bank/${editingId}` : '/api/hr/time-bank'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          record_date: form.record_date,
          entry_type: form.entry_type,
          hours,
          reason: form.reason.trim() || null,
          status: form.status,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar lançamento.')
      invalidateClientData('/api/hr/time-bank')
      setModalOpen(false)
      await loadAll()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar lançamento.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/hr/time-bank/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar lançamento.')
      invalidateClientData('/api/hr/time-bank')
      await loadAll()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar lançamento.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) => [r.employee_name, r.reason, r.notes].filter(Boolean).join(' ').toLowerCase().includes(q))
  }, [records, search])

  const stats = useMemo(() => {
    let credits = 0
    let debits = 0
    for (const r of records) {
      if (r.status !== 'approved') continue
      if (r.entry_type === 'credit') credits += Number(r.hours || 0)
      else debits += Number(r.hours || 0)
    }
    return { credits, debits, balance: credits - debits }
  }, [records])

  const columns = [
    { key: 'record_date', label: 'Data', render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—') },
    { key: 'employee_name', label: 'Funcionário', render: (v: string | null) => <span className="font-semibold text-[#3A4256]">{v || '—'}</span> },
    {
      key: 'entry_type',
      label: 'Movimento',
      render: (v: EntryType, row: TimeBankRecord) => (
        <span className={`font-semibold ${v === 'credit' ? 'text-emerald-700' : 'text-amber-700'}`}>
          {v === 'credit' ? `+${row.hours}h (Extra)` : `-${row.hours}h (Compensação)`}
        </span>
      ),
    },
    { key: 'reason', label: 'Motivo' },
    {
      key: 'status',
      label: 'Estado',
      render: (value: EntryStatus) => {
        const meta = STATUS_META[value] || STATUS_META.approved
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
          <PageHeader title="Banco de horas" description="Registe horas extras, compensações de folga e acompanhe o saldo da equipa." />
        </div>
        <button type="button" onClick={openCreateModal} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto">
          <Plus className="h-4 w-4" />
          Novo lançamento
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Horas extras (aprov.)</span>
            <PlusCircle className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">+{stats.credits.toFixed(1)} h</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Compensadas (aprov.)</span>
            <MinusCircle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">-{stats.debits.toFixed(1)} h</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Saldo líquido</span>
            <Clock3 className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.balance >= 0 ? `+${stats.balance.toFixed(1)}` : stats.balance.toFixed(1)} h</p>
        </div>
      </div>

      <div className="rounded-[20px] bg-white p-4 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar funcionário ou motivo..." className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary" />
        </div>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</div>}

      <CRUDTable columns={columns} data={filtered} onEdit={openEditModal} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <h2 className="text-lg font-bold text-[#3A4256]">{editingId ? 'Editar lançamento' : 'Novo lançamento de horas'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#6B7488] hover:bg-[#F4F7FE]"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Funcionário
                  <select required value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    <option value="">Selecione…</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Data
                  <input type="date" required value={form.record_date} onChange={(e) => setForm((f) => ({ ...f, record_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Tipo
                  <select value={form.entry_type} onChange={(e) => setForm((f) => ({ ...f, entry_type: e.target.value as EntryType }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    <option value="credit">Horas extras (+)</option>
                    <option value="debit">Compensação (-)</option>
                  </select>
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Horas
                  <input type="number" min={0.25} step="0.25" required value={form.hours} onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as EntryStatus }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium text-[#3A4256]">
                Motivo
                <input type="text" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} placeholder="Ex: Carregamento noturno, folga compensada..." className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'A guardar…' : 'Guardar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar lançamento" message="Tem certeza que deseja eliminar este lançamento de horas?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
