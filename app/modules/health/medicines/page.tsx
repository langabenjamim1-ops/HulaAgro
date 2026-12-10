'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  Bug,
  CalendarClock,
  ChevronLeft,
  PackageCheck,
  Plus,
  Search,
  Syringe,
  Thermometer,
  Timer,
  Wallet,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

interface Medication {
  id: string
  medication_name: string
  active_component?: string | null
  dosage_per_bird?: number | null
  unit?: string | null
  storage_temperature?: string | null
  expiration_date?: string | null
  stock_quantity?: number | null
  cost_per_unit?: number | null
  currency?: string | null
  notes?: string | null
}

interface FormState {
  medication_name: string
  active_component: string
  dosage_per_bird: string
  unit: string
  storage_temperature: string
  expiration_date: string
  stock_quantity: string
  cost_per_unit: string
  notes: string
}

const COMMON_MEDICINES = [
  'Amprolium 20%',
  'Toltrazuril 2.5%',
  'Enrofloxacina 10%',
  'Oxitetraciclina LA',
  'Tilosina Tartarato',
  'Sulfadimidina Sódica',
  'Complexo Vitamínico AD3E',
  'Eletrólitos + Vitamina C',
  'Levamisol / Piperazina',
  'Iodo Glicerinado',
]

const UNITS = ['ml', 'g', 'mg', 'L', 'kg', 'frasco', 'saqueta', 'dose']

const STORAGE_OPTIONS = [
  'Temperatura ambiente (15–25 °C)',
  'Local fresco e seco (< 25 °C)',
  'Refrigerado (2–8 °C)',
  'Proteger da luz solar direta',
]

function emptyForm(): FormState {
  return {
    medication_name: '',
    active_component: '',
    dosage_per_bird: '',
    unit: 'ml',
    storage_temperature: 'Local fresco e seco (< 25 °C)',
    expiration_date: '',
    stock_quantity: '0',
    cost_per_unit: '0',
    notes: '',
  }
}

function getExpiryStatus(expirationDate?: string | null): 'ok' | 'expiring' | 'expired' | 'none' {
  if (!expirationDate) return 'none'
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiry = new Date(`${expirationDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(expiry.getTime())) return 'none'
  const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / 86400000)
  if (diffDays < 0) return 'expired'
  if (diffDays <= 30) return 'expiring'
  return 'ok'
}

export default function MedicinesPage() {
  const [records, setRecords] = useState<Medication[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [alertFilter, setAlertFilter] = useState<'all' | 'low_stock' | 'expiring' | 'expired'>('all')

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
      const data: unknown = await getClientJson(pagedEndpoint('/api/medications', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os medicamentos.')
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
      medication_name: record.medication_name || '',
      active_component: record.active_component || '',
      dosage_per_bird: record.dosage_per_bird != null ? String(record.dosage_per_bird) : '',
      unit: record.unit || 'ml',
      storage_temperature: record.storage_temperature || 'Local fresco e seco (< 25 °C)',
      expiration_date: record.expiration_date?.slice(0, 10) || '',
      stock_quantity: String(record.stock_quantity ?? 0),
      cost_per_unit: String(record.cost_per_unit ?? 0),
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const stock = Number(form.stock_quantity || 0)
    const cost = Number(form.cost_per_unit || 0)
    const dosage = form.dosage_per_bird.trim() ? Number(form.dosage_per_bird) : null

    if (!form.medication_name.trim()) {
      setFormError('Indique o nome do medicamento.')
      return
    }
    if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(cost) || cost < 0) {
      setFormError('O stock e o custo unitário não podem ser negativos.')
      return
    }
    if (dosage !== null && (!Number.isFinite(dosage) || dosage < 0)) {
      setFormError('A dosagem por ave não pode ser negativa.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/medications/${editingId}` : '/api/medications'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medication_name: form.medication_name.trim(),
          active_component: form.active_component.trim() || null,
          dosage_per_bird: dosage,
          unit: form.unit || 'ml',
          storage_temperature: form.storage_temperature.trim() || null,
          expiration_date: form.expiration_date || null,
          stock_quantity: stock,
          cost_per_unit: cost,
          currency: 'MZN',
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o medicamento.')
      }

      invalidateClientData('/api/medications')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar medicamento.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/medications/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar medicamento')
      invalidateClientData('/api/medications')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar medicamento.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      const stock = Number(record.stock_quantity || 0)
      const expiry = getExpiryStatus(record.expiration_date)
      if (alertFilter === 'low_stock' && stock > 5) return false
      if (alertFilter === 'expiring' && expiry !== 'expiring') return false
      if (alertFilter === 'expired' && expiry !== 'expired') return false
      if (!q) return true
      return [
        record.medication_name,
        record.active_component,
        record.storage_temperature,
        record.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, alertFilter])

  const stats = useMemo(() => {
    let lowStock = 0
    let expiringOrExpired = 0
    let stockValue = 0
    for (const r of records) {
      const stock = Number(r.stock_quantity || 0)
      const cost = Number(r.cost_per_unit || 0)
      if (stock <= 5) lowStock += 1
      const exp = getExpiryStatus(r.expiration_date)
      if (exp === 'expiring' || exp === 'expired') expiringOrExpired += 1
      stockValue += stock * cost
    }
    return {
      total: records.length,
      lowStock,
      expiringOrExpired,
      stockValue,
    }
  }, [records])

  const columns = [
    {
      key: 'medication_name',
      label: 'Medicamento',
      render: (value: string, row: Medication) => (
        <div>
          <p className="font-semibold text-[#292F29]">{value}</p>
          {row.active_component && <p className="text-xs text-[#737B72]">{row.active_component}</p>}
        </div>
      ),
    },
    {
      key: 'dosage_per_bird',
      label: 'Dosagem / Conservação',
      render: (value: number | null, row: Medication) => (
        <div>
          <p className="text-sm text-[#292F29]">
            {value != null ? `${value} ${row.unit || 'ml'} / ave` : '—'}
          </p>
          {row.storage_temperature && <p className="text-xs text-[#737B72]">{row.storage_temperature}</p>}
        </div>
      ),
    },
    {
      key: 'stock_quantity',
      label: 'Stock',
      render: (value: number | null, row: Medication) => {
        const qty = Number(value || 0)
        const badgeClass =
          qty <= 0
            ? 'bg-red-50 text-red-700 border-red-200'
            : qty <= 5
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
            {qty} {row.unit || 'un'}
          </span>
        )
      },
    },
    {
      key: 'expiration_date',
      label: 'Validade',
      render: (value: string | null) => {
        if (!value) return '—'
        const formatted = new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ')
        const status = getExpiryStatus(value)
        if (status === 'expired') {
          return (
            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              Expirado ({formatted})
            </span>
          )
        }
        if (status === 'expiring') {
          return (
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              A expirar ({formatted})
            </span>
          )
        }
        return formatted
      },
    },
    {
      key: 'cost_per_unit',
      label: 'Custo unitário',
      render: (value: number | null, row: Medication) =>
        `${row.currency || 'MZN'} ${Number(value || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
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
            title="Medicamentos"
            description="Organize medicamentos veterinários, validade, conservação e níveis de stock."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo medicamento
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
          href="/modules/health/vaccination"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Syringe className="h-3.5 w-3.5 text-[#34472D]" />
          Vacinação
        </Link>
        <Link
          href="/modules/health/diseases"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Bug className="h-3.5 w-3.5 text-[#34472D]" />
          Doenças
        </Link>
        <Link
          href="/modules/health/quarantine"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
        >
          <Timer className="h-3.5 w-3.5 text-[#34472D]" />
          Quarentena
        </Link>
      </div>

      {/* Resumo de stock e validade */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Medicamentos</span>
            <PackageCheck className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Stock baixo (≤ 5)</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.lowStock}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Validade crítica</span>
            <CalendarClock className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">{stats.expiringOrExpired}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Valor em stock</span>
            <Wallet className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-xl font-bold text-[#292F29]">
            MZN {stats.stockValue.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar medicamento, princípio ativo ou conservação..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={alertFilter}
          onChange={(e) => setAlertFilter(e.target.value as 'all' | 'low_stock' | 'expiring' | 'expired')}
          aria-label="Filtrar por estado de stock ou validade"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os medicamentos</option>
          <option value="low_stock">Stock baixo ou esgotado (≤ 5)</option>
          <option value="expiring">A expirar nos próximos 30 dias</option>
          <option value="expired">Expirados</option>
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
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] transition-colors hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar mais medicamentos'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Medicamento */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar medicamento' : 'Novo medicamento'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Controle quantidades em stock, validade e condições de armazenamento.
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
                  Nome do medicamento
                  <input
                    type="text"
                    required
                    list="common-medicines-list"
                    value={form.medication_name}
                    onChange={(e) => setForm((f) => ({ ...f, medication_name: e.target.value }))}
                    placeholder="Ex: Amprolium 20%, Enrofloxacina..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="common-medicines-list">
                    {COMMON_MEDICINES.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Princípio ativo
                  <input
                    type="text"
                    value={form.active_component}
                    onChange={(e) => setForm((f) => ({ ...f, active_component: e.target.value }))}
                    placeholder="Ex: Cloridrato de amprólio"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Dosagem por ave
                  <input
                    type="number"
                    min={0}
                    step="0.001"
                    value={form.dosage_per_bird}
                    onChange={(e) => setForm((f) => ({ ...f, dosage_per_bird: e.target.value }))}
                    placeholder="Ex: 0.5"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Unidade
                  <select
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Validade
                  <input
                    type="date"
                    value={form.expiration_date}
                    onChange={(e) => setForm((f) => ({ ...f, expiration_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Stock disponível
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.stock_quantity}
                    onChange={(e) => setForm((f) => ({ ...f, stock_quantity: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Custo unitário (MZN)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.cost_per_unit}
                    onChange={(e) => setForm((f) => ({ ...f, cost_per_unit: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Conservação
                  <select
                    value={form.storage_temperature}
                    onChange={(e) => setForm((f) => ({ ...f, storage_temperature: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {STORAGE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Observações / Período de carência
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Ex: Carência de 7 dias antes do abate; diluir 1 ml por litro de água..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Adicionar medicamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar medicamento"
        message="Tem certeza que deseja eliminar este medicamento do inventário? Esta ação não pode ser desfeita."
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
