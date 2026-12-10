'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  Boxes,
  CheckCircle2,
  Clock3,
  Plus,
  Search,
  Truck,
  Wallet,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import WialonPage from '@/app/modules/wialon/page'

type SupplyStatus = 'pending' | 'ordered' | 'received' | 'cancelled'

interface SupplyRecord {
  id: string
  purchase_date: string
  supplier_name?: string | null
  product_type: string
  quantity: number
  unit?: string | null
  unit_cost?: number | null
  total_cost?: number | null
  currency?: string | null
  delivery_date?: string | null
  status: SupplyStatus
  notes?: string | null
}

interface FormState {
  purchase_date: string
  supplier_name: string
  product_type: string
  quantity: string
  unit: string
  unit_cost: string
  status: SupplyStatus
  notes: string
  record_in_costs: boolean
  cost_type: string
}

const STATUS_META: Record<SupplyStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  ordered: { label: 'Em trânsito / Encomendado', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  received: { label: 'Recebido', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelado', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const FUEL_PRODUCTS = [
  'Gasóleo (Diesel)',
  'Gasolina',
  'Gás GLP (Aquecimento / Campânulas)',
  'Óleo de motor / Lubrificantes',
  'AdBlue / Aditivo de combustível',
]

const UNITS = ['litros', 'kg', 'botijas', 'galões']

function emptyForm(): FormState {
  return {
    purchase_date: new Date().toISOString().slice(0, 10),
    supplier_name: '',
    product_type: 'Gasóleo (Diesel)',
    quantity: '1',
    unit: 'litros',
    unit_cost: '',
    status: 'received',
    notes: '',
    record_in_costs: false,
    cost_type: 'fuel_supplies',
  }
}

function formatMoney(value: number, currency = 'MZN') {
  return `${currency} ${Number(value || 0).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export default function SuppliesPage() {
  const [tab, setTab] = useState<'records' | 'fleet'>('records')
  const [records, setRecords] = useState<SupplyRecord[]>([])
  const [registeredSuppliers, setRegisteredSuppliers] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | SupplyStatus>('all')
  const [supplierFilter, setSupplierFilter] = useState<string>('all')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void fetchSupplies()
    void fetch('/api/suppliers')
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) {
          setRegisteredSuppliers(list.map((s: { supplier_name?: string }) => s.supplier_name || '').filter(Boolean))
        }
      })
      .catch(() => {})
  }, [])

  async function fetchSupplies(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/purchases', offset))
      if (Array.isArray(data)) {
        const fuelOnly = (data as SupplyRecord[]).filter((item) =>
          /gas[oó]leo|diesel|gasolina|g[aá]s|glp|combust[ií]vel|lubrificante|[oó]leo|adblue/i.test(
            item.product_type || ''
          )
        )
        setRecords((current) => (append ? [...current, ...fuelOnly] : fuelOnly))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os abastecimentos.')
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
      purchase_date: record.purchase_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      supplier_name: record.supplier_name || '',
      product_type: record.product_type || '',
      quantity: String(record.quantity ?? 1),
      unit: record.unit || 'litros',
      unit_cost: record.unit_cost != null ? String(record.unit_cost) : '',
      status: (record.status in STATUS_META ? record.status : 'received') as SupplyStatus,
      notes: record.notes || '',
      record_in_costs: false,
      cost_type: 'fuel_supplies',
    })
    setFormError('')
    setModalOpen(true)
  }

  const computedTotal = useMemo(() => {
    const qty = Number(form.quantity || 0)
    const unitCost = Number(form.unit_cost || 0)
    if (!Number.isFinite(qty) || !Number.isFinite(unitCost)) return 0
    return Math.round(qty * unitCost * 100) / 100
  }, [form.quantity, form.unit_cost])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const qty = Number(form.quantity)
    const unitCost = Number(form.unit_cost || 0)
    if (!form.supplier_name.trim()) {
      setFormError('Indique o fornecedor ou posto de abastecimento.')
      return
    }
    if (!form.product_type.trim()) {
      setFormError('Indique o item ou insumo abastecido.')
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('A quantidade deve ser maior que 0.')
      return
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      setFormError('O custo unitário não pode ser negativo.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/purchases/${editingId}` : '/api/purchases'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchase_date: form.purchase_date,
          supplier_name: form.supplier_name.trim(),
          product_type: form.product_type.trim(),
          quantity: qty,
          unit: form.unit || 'un',
          unit_cost: unitCost,
          total_cost: computedTotal,
          currency: 'MZN',
          status: form.status,
          notes: form.notes.trim() || null,
          record_in_costs: !editingId && form.record_in_costs,
          cost_type: form.cost_type,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar o abastecimento.')

      invalidateClientData('/api/purchases')
      if (!editingId && form.record_in_costs) invalidateClientData('/api/costs')
      setModalOpen(false)
      await fetchSupplies()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar abastecimento.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/purchases/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar abastecimento.')
      invalidateClientData('/api/purchases')
      await fetchSupplies()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar abastecimento.')
    } finally {
      setIsDeleting(false)
    }
  }

  const suppliers = useMemo(
    () =>
      Array.from(
        new Set([...registeredSuppliers, ...records.map((r) => r.supplier_name || '').filter(Boolean)])
      ).sort(),
    [registeredSuppliers, records]
  )

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (supplierFilter !== 'all' && (r.supplier_name || '') !== supplierFilter) return false
      if (dateStart && r.purchase_date < dateStart) return false
      if (dateEnd && r.purchase_date > dateEnd) return false
      if (!q) return true
      return [r.product_type, r.supplier_name, r.notes].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [records, statusFilter, supplierFilter, dateStart, dateEnd, search])

  const stats = useMemo(() => {
    let totalCost = 0
    let received = 0
    let pending = 0
    for (const r of filteredRecords) {
      totalCost += Number(r.total_cost || 0)
      if (r.status === 'received') received += 1
      else if (r.status === 'pending' || r.status === 'ordered') pending += 1
    }
    return { count: filteredRecords.length, totalCost, received, pending }
  }, [filteredRecords])

  const columns = [
    {
      key: 'purchase_date',
      label: 'Data',
      render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'product_type',
      label: 'Insumo / Abastecimento',
      render: (v: string) => <span className="font-semibold text-[#292F29]">{v || '—'}</span>,
    },
    { key: 'supplier_name', label: 'Fornecedor' },
    {
      key: 'quantity',
      label: 'Quantidade',
      render: (v: number, row: SupplyRecord) => `${v ?? 0} ${row.unit || ''}`.trim(),
    },
    {
      key: 'total_cost',
      label: 'Valor total',
      render: (v: number, row: SupplyRecord) => (
        <strong className="text-[#292F29]">{formatMoney(v, row.currency || 'MZN')}</strong>
      ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: SupplyStatus) => {
        const meta = STATUS_META[value] || STATUS_META.received
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        )
      },
    },
  ]

  const tabs = [
    { id: 'records' as const, label: 'Abastecimentos', icon: Boxes },
    { id: 'fleet' as const, label: 'Frota', icon: Truck },
  ]

  return (
    <div className="space-y-5 font-sans">
      <div role="tablist" className="flex gap-1 border-b border-[#E5E8E2]">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === id
                ? 'border-[#34472D] text-[#292F29]'
                : 'border-transparent text-[#737B72] hover:text-[#292F29]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'fleet' ? (
        <WialonPage />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PageHeader
              title="Abastecimentos"
              description="Registe e acompanhe abastecimentos de combustível (gasóleo, gasolina, gás GLP e lubrificantes) para viaturas, geradores e aquecimento."
            />
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Novo abastecimento
            </button>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[20px] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
                <span>Total de abastecimentos</span>
                <Boxes className="h-4 w-4 text-[#34472D]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.count}</p>
            </div>
            <div className="rounded-[20px] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
                <span>Valor acumulado</span>
                <Wallet className="h-4 w-4 text-[#34472D]" />
              </div>
              <p className="mt-2 truncate text-xl font-bold text-[#292F29]">{formatMoney(stats.totalCost)}</p>
            </div>
            <div className="rounded-[20px] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
                <span>Recebidos</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.received}</p>
            </div>
            <div className="rounded-[20px] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
                <span>Pendentes / trânsito</span>
                <Clock3 className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">{stats.pending}</p>
            </div>
          </div>

          {/* Filtros */}
          <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar insumo, fornecedor ou notas..."
                className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | SupplyStatus)}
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
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              aria-label="Filtrar por fornecedor"
              className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary"
            >
              <option value="all">Todos os fornecedores</option>
              {suppliers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="date"
                value={dateStart}
                onChange={(e) => setDateStart(e.target.value)}
                aria-label="Data inicial"
                className="w-full rounded-xl border border-[#E5E8E2] bg-white px-2.5 py-2 text-xs text-[#292F29] outline-none focus:border-primary"
              />
              <input
                type="date"
                value={dateEnd}
                onChange={(e) => setDateEnd(e.target.value)}
                aria-label="Data final"
                className="w-full rounded-xl border border-[#E5E8E2] bg-white px-2.5 py-2 text-xs text-[#292F29] outline-none focus:border-primary"
              />
            </div>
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
                onClick={() => void fetchSupplies(records.length, true)}
                disabled={loadingMore}
                className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60"
              >
                {loadingMore ? 'A carregar…' : 'Carregar mais registos'}
              </button>
            </div>
          )}

          {/* Modal Criar / Editar Abastecimento */}
          {modalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
              <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#292F29]">
                      {editingId ? 'Editar abastecimento' : 'Novo abastecimento'}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#737B72]">
                      Registe entradas de combustível (gasóleo, gasolina, gás GLP e lubrificantes).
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
                      Data
                      <input
                        type="date"
                        required
                        value={form.purchase_date}
                        onChange={(e) => setForm((f) => ({ ...f, purchase_date: e.target.value }))}
                        className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>

                    <label className="block text-sm font-medium text-[#292F29]">
                      Estado
                      <select
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as SupplyStatus }))}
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

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-[#292F29]">
                      Fornecedor / Posto
                      <input
                        type="text"
                        required
                        list="supply-suppliers-list"
                        value={form.supplier_name}
                        onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))}
                        placeholder="Ex: Petromoc, Galp, Higest..."
                        className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                      <datalist id="supply-suppliers-list">
                        {suppliers.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </label>

                    <label className="block text-sm font-medium text-[#292F29]">
                      Produto de combustível
                      <select
                        required
                        value={FUEL_PRODUCTS.includes(form.product_type) ? form.product_type : '__custom__'}
                        onChange={(e) => {
                          const val = e.target.value
                          setForm((f) => ({
                            ...f,
                            product_type: val === '__custom__' ? '' : val,
                          }))
                        }}
                        className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        {FUEL_PRODUCTS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <label className="block text-sm font-medium text-[#292F29]">
                      Quantidade
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        required
                        value={form.quantity}
                        onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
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
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-sm font-medium text-[#292F29]">
                      Preço unit. (MZN)
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={form.unit_cost}
                        onChange={(e) => setForm((f) => ({ ...f, unit_cost: e.target.value }))}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>

                    <div className="flex flex-col justify-end">
                      <span className="text-xs font-medium text-[#737B72]">Total</span>
                      <div className="mt-1 rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] px-3 py-2 text-sm font-bold text-[#292F29]">
                        {formatMoney(computedTotal)}
                      </div>
                    </div>
                  </div>

                  {!editingId && (
                    <div className="rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] p-3">
                      <label className="flex items-center gap-2 text-sm font-medium text-[#292F29]">
                        <input
                          type="checkbox"
                          checked={form.record_in_costs}
                          onChange={(e) => setForm((f) => ({ ...f, record_in_costs: e.target.checked }))}
                          className="h-4 w-4 rounded border-[#E5E8E2]"
                        />
                        Lançar automaticamente também em Custos
                      </label>
                      {form.record_in_costs && (
                        <select
                          value={form.cost_type}
                          onChange={(e) => setForm((f) => ({ ...f, cost_type: e.target.value }))}
                          aria-label="Categoria de custo"
                          className="mt-2 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-xs text-[#292F29] outline-none focus:border-primary"
                        >
                          <option value="fuel_supplies">Abastecimentos e Combustível</option>
                          <option value="deliveries">Entregas aos Clientes</option>
                          <option value="utilities">Energia e Água</option>
                        </select>
                      )}
                    </div>
                  )}

                  <label className="block text-sm font-medium text-[#292F29]">
                    Observações
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                      placeholder="Matrícula da viatura, gerador, galpão de destino..."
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
                      {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar abastecimento'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <ConfirmDialog
            isOpen={deleteId !== null}
            title="Eliminar abastecimento"
            message="Tem certeza que deseja eliminar este registo de abastecimento? Esta ação não pode ser desfeita."
            confirmText="Eliminar"
            cancelText="Cancelar"
            isDangerous
            isLoading={isDeleting}
            onConfirm={handleDelete}
            onCancel={() => setDeleteId(null)}
          />
        </>
      )}
    </div>
  )
}
