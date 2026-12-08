'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Plus, Search, Star, X } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type EvaluationStatus = 'draft' | 'completed' | 'acknowledged'

interface EvaluationRecord {
  id: string
  employee_id: string
  employee_name?: string | null
  evaluation_date: string
  period_label?: string | null
  score: number
  evaluator_name?: string | null
  strengths?: string | null
  improvements?: string | null
  status: EvaluationStatus
}

interface EmployeeOption {
  id: string
  employee_name: string
}

interface FormState {
  employee_id: string
  evaluation_date: string
  period_label: string
  score: string
  evaluator_name: string
  strengths: string
  improvements: string
  status: EvaluationStatus
}

const STATUS_META: Record<EvaluationStatus, { label: string; badgeClass: string }> = {
  draft: { label: 'Rascunho', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  completed: { label: 'Concluída', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  acknowledged: { label: 'Assinada', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
}

function emptyForm(defaultEmpId = ''): FormState {
  return {
    employee_id: defaultEmpId,
    evaluation_date: new Date().toISOString().slice(0, 10),
    period_label: '',
    score: '8',
    evaluator_name: '',
    strengths: '',
    improvements: '',
    status: 'completed',
  }
}

export default function EvaluationsPage() {
  const [records, setRecords] = useState<EvaluationRecord[]>([])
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
      const [ev, em] = await Promise.all([
        getClientJson<EvaluationRecord[]>('/api/hr/evaluations'),
        getClientJson<EmployeeOption[]>('/api/employees').catch(() => []),
      ])
      setRecords(Array.isArray(ev) ? ev : [])
      setEmployees(Array.isArray(em) ? em : [])
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Falha ao carregar avaliações.')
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
      evaluation_date: rec.evaluation_date?.slice(0, 10) || '',
      period_label: rec.period_label || '',
      score: String(rec.score ?? 0),
      evaluator_name: rec.evaluator_name || '',
      strengths: rec.strengths || '',
      improvements: rec.improvements || '',
      status: (rec.status in STATUS_META ? rec.status : 'completed') as EvaluationStatus,
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const score = Number(form.score)
    if (!form.employee_id) {
      setFormError('Selecione o funcionário.')
      return
    }
    if (!Number.isFinite(score) || score < 0 || score > 10) {
      setFormError('A pontuação deve estar entre 0 e 10.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/hr/evaluations/${editingId}` : '/api/hr/evaluations'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          evaluation_date: form.evaluation_date,
          period_label: form.period_label.trim() || null,
          score,
          evaluator_name: form.evaluator_name.trim() || null,
          strengths: form.strengths.trim() || null,
          improvements: form.improvements.trim() || null,
          status: form.status,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar avaliação.')
      invalidateClientData('/api/hr/evaluations')
      setModalOpen(false)
      await loadAll()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar avaliação.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/hr/evaluations/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar avaliação.')
      invalidateClientData('/api/hr/evaluations')
      await loadAll()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar avaliação.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) =>
      [r.employee_name, r.period_label, r.evaluator_name, r.strengths].filter(Boolean).join(' ').toLowerCase().includes(q)
    )
  }, [records, search])

  const avgScore = useMemo(() => {
    if (!records.length) return '—'
    const avg = records.reduce((s, r) => s + Number(r.score || 0), 0) / records.length
    return `${avg.toFixed(1)} / 10`
  }, [records])

  const columns = [
    { key: 'evaluation_date', label: 'Data', render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—') },
    { key: 'employee_name', label: 'Funcionário', render: (v: string | null) => <span className="font-semibold text-[#3A4256]">{v || '—'}</span> },
    { key: 'period_label', label: 'Período' },
    { key: 'score', label: 'Pontuação', render: (v: number) => <strong className="text-[#2FB394]">{Number(v || 0).toFixed(1)} / 10</strong> },
    { key: 'evaluator_name', label: 'Avaliador' },
    {
      key: 'status',
      label: 'Estado',
      render: (value: EvaluationStatus) => {
        const meta = STATUS_META[value] || STATUS_META.completed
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
          <PageHeader title="Avaliações" description="Acompanhe avaliações de desempenho, pontos fortes e planos de melhoria da equipa." />
        </div>
        <button type="button" onClick={openCreateModal} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto">
          <Plus className="h-4 w-4" />
          Nova avaliação
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Avaliações registadas</span>
            <Star className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{records.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Média de desempenho</span>
            <Star className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#2FB394]">{avgScore}</p>
        </div>
      </div>

      <div className="rounded-[20px] bg-white p-4 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar funcionário, período ou avaliador..." className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary" />
        </div>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</div>}

      <CRUDTable columns={columns} data={filtered} onEdit={openEditModal} onDelete={(id) => setDeleteId(id)} loading={loading} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <h2 className="text-lg font-bold text-[#3A4256]">{editingId ? 'Editar avaliação' : 'Nova avaliação de desempenho'}</h2>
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
                  <input type="date" required value={form.evaluation_date} onChange={(e) => setForm((f) => ({ ...f, evaluation_date: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#3A4256]">
                  Período
                  <input type="text" value={form.period_label} onChange={(e) => setForm((f) => ({ ...f, period_label: e.target.value }))} placeholder="Ex: 4º Trimestre 2026" className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Pontuação (0–10)
                  <input type="number" min={0} max={10} step="0.5" required value={form.score} onChange={(e) => setForm((f) => ({ ...f, score: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-medium text-[#3A4256]">
                  Estado
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as EvaluationStatus }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium text-[#3A4256]">
                Avaliador
                <input type="text" value={form.evaluator_name} onChange={(e) => setForm((f) => ({ ...f, evaluator_name: e.target.value }))} placeholder="Nome do encarregado ou gestor" className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              <label className="block text-sm font-medium text-[#3A4256]">
                Pontos fortes
                <textarea rows={2} value={form.strengths} onChange={(e) => setForm((f) => ({ ...f, strengths: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              <label className="block text-sm font-medium text-[#3A4256]">
                Pontos a melhorar
                <textarea rows={2} value={form.improvements} onChange={(e) => setForm((f) => ({ ...f, improvements: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E3E9F5] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'A guardar…' : 'Guardar avaliação'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} title="Eliminar avaliação" message="Tem certeza que deseja eliminar esta avaliação?" confirmText="Eliminar" cancelText="Cancelar" isDangerous isLoading={isDeleting} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
    </div>
  )
}
