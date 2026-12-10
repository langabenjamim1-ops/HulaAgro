'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock3,
  Plus,
  Search,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

type PurchaseStatus = 'pending' | 'ordered' | 'received' | 'cancelled'

interface Purchase {
  id: string
  purchase_date: string
  supplier_name: string
  product_type: string
  quantity: number
  unit?: string | null
  unit_cost?: number | null
  total_cost?: number | null
  currency?: string | null
  delivery_date?: string | null
  status: PurchaseStatus
  notes?: string | null
}

interface FormState {
  purchase_date: string
  supplier_name: string
  product_type: string
  quantity: string
  unit: string
  unit_cost: string
  delivery_date: string
  status: PurchaseStatus
  notes: string
  record_in_costs: boolean
  cost_type: string
}

const STATUS_META: Record<PurchaseStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  ordered: { label: 'Encomendada', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  received: { label: 'Recebida', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const PRODUCT_SUGGESTIONS = [
  'Ração inicial',
  'Ração de crescimento',
  'Ração de postura',
  'Pintos de 1 dia',
  'Vacinas',
  'Medicamentos e vitaminas',
  'Desinfetantes e cal',
  'Casca de arroz / Maravalha',
  'Cuvetes e embalagens',
  'Gasóleo / Gás',
  'Bebedouros / Comedouros',
]

const UNITS = ['kg', 'sacos', 'unidades', 'litros', 'ml', 'caixas', 'doses', 'ton']

function emptyForm(): FormState {
  return {
    purchase_date: new Date().toISOString().slice(0, 10),
    supplier_name: '',
    product_type: '',
    quantity: '1',
    unit: 'sacos',
    unit_cost: '',
    delivery_date: '',
    status: 'received',
    notes: '',
    record_in_costs: false,
    cost_type: 'feed',
  }
}

function formatMoney(value: number, currency = 'MZN') {
  return `${currency} ${Number(value || 0).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [registeredSuppliers, setRegisteredSuppliers] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all')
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
    void fetchPurchases()
    void fetch('/api/suppliers')
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) {
          setRegisteredSuppliers(list.map((s: { supplier_name?: string }) => s.supplier_name || '').filter(Boolean))
        }
      })
      .catch(() => {})
  }, [])

  async function fetchPurchases(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/purchases', offset))
      if (Array.isArray(data)) {
        setPurchases((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setPurchases([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar as compras.')
      if (!append) setPurchases([])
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
    const record = purchases.find((item) => item.id === id)
    if (!record) return
    setEditingId(id)
    setForm({
      purchase_date: record.purchase_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      supplier_name: record.supplier_name || '',
      product_type: record.product_type || '',
      quantity: String(record.quantity ?? 1),
      unit: record.unit || 'un',
      unit_cost: record.unit_cost != null ? String(record.unit_cost) : '',
      delivery_date: record.delivery_date?.slice(0, 10) || '',
      status: (record.status in STATUS_META ? record.status : 'received') as PurchaseStatus,
      notes: record.notes || '',
      record_in_costs: false,
      cost_type: 'feed',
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
      setFormError('Indique o nome do fornecedor.')
      return
    }
    if (!form.product_type.trim()) {
      setFormError('Indique o produto ou insumo comprado.')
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
          delivery_date: form.delivery_date || null,
          status: form.status,
          notes: form.notes.trim() || null,
          record_in_costs: !editingId && form.record_in_costs,
          cost_type: form.cost_type,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar a compra.')

      invalidateClientData('/api/purchases')
      if (!editingId && form.record_in_costs) invalidateClientData('/api/costs')
      setModalOpen(false)
      await fetchPurchases()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar compra.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/purchases/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar compra.')
      invalidateClientData('/api/purchases')
      await fetchPurchases()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar compra.')
    } finally {
      setIsDeleting(false)
    }
  }

  const suppliers = useMemo(
    () =>
      Array.from(
        new Set([...registeredSuppliers, ...purchases.map((p) => p.supplier_name).filter(Boolean)])
      ).sort(),
    [registeredSuppliers, purchases]
  )

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase()
    return purchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (supplierFilter !== 'all' && p.supplier_name !== supplierFilter) return false
      if (dateStart && p.purchase_date < dateStart) return false
      if (dateEnd && p.purchase_date > dateEnd) return false
      if (!q) return true
      return [p.supplier_name, p.product_type, p.notes].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [purchases, statusFilter, supplierFilter, dateStart, dateEnd, search])

  const stats = useMemo(() => {
    let totalSpent = 0
    let pendingCount = 0
    let receivedCount = 0
    for (const p of filteredPurchases) {
      totalSpent += Number(p.total_cost || 0)
      if (p.status === 'pending' || p.status === 'ordered') pendingCount += 1
      else if (p.status === 'received') receivedCount += 1
    }
    return {
      count: filteredPurchases.length,
      totalSpent,
      pendingCount,
      receivedCount,
    }
  }, [filteredPurchases])

  const columns = [
    {
      key: 'purchase_date',
      label: 'Data',
      render: (v: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'),
    },
    {
      key: 'supplier_name',
      label: 'Fornecedor',
      render: (v: string) => <span className="font-semibold text-[#292F29]">{v || '—'}</span>,
    },
    { key: 'product_type', label: 'Produto / Insumo' },
    {
      key: 'quantity',
      label: 'Quantidade',
      render: (v: number, row: Purchase) => `${v ?? 0} ${row.unit || 'un'}`,
    },
    {
      key: 'total_cost',
      label: 'Total',
      render: (v: number, row: Purchase) => (
        <div>
          <strong className="text-[#292F29]">{formatMoney(v, row.currency || 'MZN')}</strong>
          {row.unit_cost != null && (
            <p className="text-xs text-[#737B72]">{formatMoney(row.unit_cost, row.currency || 'MZN')} / {row.unit || 'un'}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (value: PurchaseStatus) => {
        const meta = STATUS_META[value] || STATUS_META.received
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
        <PageHeader
          title="Compras"
          description="Aquisições, fornecedores, guias/faturas e receção de pintos, ração, medicamentos e materiais (incluindo entradas geradas ao criar lotes)."
        />
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Nova compra
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Compras registadas</span>
            <ShoppingCart className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.count}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total investido</span>
            <Wallet className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 truncate text-xl font-bold text-[#292F29]">{formatMoney(stats.totalSpent)}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Em curso / pendentes</span>
            <Clock3 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.pendingCount}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Recebidas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.receivedCount}</p>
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
            placeholder="Pesquisar fornecedor, produto ou notas..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | PurchaseStatus)}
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
        data={filteredPurchases}
        onEdit={openEditModal}
        onDelete={(id) => setDeleteId(id)}
        loading={loading}
      />

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void fetchPurchases(purchases.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar compras anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Compra */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar compra' : 'Nova compra'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  O total é calculado automaticamente a partir da quantidade e do custo unitário.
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
                  Data da compra
                  <input
                    type="date"
                    required
                    value={form.purchase_date}
                    onChange={(e) => setForm((f) => ({ ...f, purchase_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Data de entrega
                  <input
                    type="date"
                    value={form.delivery_date}
                    onChange={(e) => setForm((f) => ({ ...f, delivery_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Estado
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as PurchaseStatus }))}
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
                  Fornecedor
                  <input
                    type="text"
                    required
                    list="purchase-suppliers-list"
                    value={form.supplier_name}
                    onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))}
                    placeholder="Nome do fornecedor"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="purchase-suppliers-list">
                    {suppliers.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Produto / Insumo
                  <input
                    type="text"
                    required
                    list="purchase-products-list"
                    value={form.product_type}
                    onChange={(e) => setForm((f) => ({ ...f, product_type: e.target.value }))}
                    placeholder="Ex: Ração inicial, Vacinas..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="purchase-products-list">
                    {PRODUCT_SUGGESTIONS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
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
                  <span className="text-xs font-medium text-[#737B72]">Total calculado</span>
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
                    Lançar automaticamente também no módulo de Custos
                  </label>
                  {form.record_in_costs && (
                    <select
                      value={form.cost_type}
                      onChange={(e) => setForm((f) => ({ ...f, cost_type: e.target.value }))}
                      aria-label="Categoria de custo associada"
                      className="mt-2 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-xs text-[#292F29] outline-none focus:border-primary"
                    >
                      <option value="feed">Ração e Nutrição</option>
                      <option value="chicks">Aquisição de Pintos / Aves</option>
                      <option value="health">Saúde / Veterinária</option>
                      <option value="cleaning">Limpeza e Biossegurança</option>
                      <option value="bedding">Cama de Aviário</option>
                      <option value="fuel_supplies">Abastecimentos e Combustível</option>
                      <option value="packaging">Embalagens e Materiais</option>
                      <option value="maintenance">Manutenção e Reparações</option>
                      <option value="operational">Outros Operacionais</option>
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
                  placeholder="Referência da fatura, lote de ração, condições de entrega..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar compra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar compra"
        message="Tem certeza que deseja eliminar este registo de compra? Esta ação não pode ser desfeita."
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
