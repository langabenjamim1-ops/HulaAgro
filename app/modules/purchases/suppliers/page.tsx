'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  Edit2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

interface SupplierRecord {
  id: string
  supplier_name: string
  category?: string | null
  phone?: string | null
  email?: string | null
  location?: string | null
  nuit?: string | null
  notes?: string | null
  is_active: boolean
  purchases_count?: number
  total_spent?: number
  last_purchase_date?: string | null
}

interface FormState {
  supplier_name: string
  category: string
  phone: string
  email: string
  location: string
  nuit: string
  notes: string
}

const SUPPLIER_CATEGORIES = [
  'Ração e Nutrição',
  'Pintos e Aves',
  'Medicamentos e Vacinas',
  'Limpeza e Biossegurança',
  'Embalagens e Materiais',
  'Combustível e Abastecimentos',
  'Equipamentos e Manutenção',
  'Transporte e Entregas',
  'Outros',
]

function emptyForm(): FormState {
  return {
    supplier_name: '',
    category: 'Ração e Nutrição',
    phone: '',
    email: '',
    location: '',
    nuit: '',
    notes: '',
  }
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void fetchSuppliers()
  }, [])

  async function fetchSuppliers() {
    try {
      setLoading(true)
      setLoadError('')
      const data = await getClientJson<SupplierRecord[]>('/api/suppliers')
      setSuppliers(Array.isArray(data) ? data : [])
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os fornecedores.')
      setSuppliers([])
    } finally {
      setLoading(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm())
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(supplier: SupplierRecord) {
    setEditingId(supplier.id)
    setForm({
      supplier_name: supplier.supplier_name || '',
      category: supplier.category || 'Ração e Nutrição',
      phone: supplier.phone || '',
      email: supplier.email || '',
      location: supplier.location || '',
      nuit: supplier.nuit || '',
      notes: supplier.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!form.supplier_name.trim()) {
      setFormError('Indique o nome do fornecedor.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/suppliers/${editingId}` : '/api/suppliers'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_name: form.supplier_name.trim(),
          category: form.category.trim() || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          location: form.location.trim() || null,
          nuit: form.nuit.trim() || null,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar o fornecedor.')

      invalidateClientData('/api/suppliers')
      setModalOpen(false)
      await fetchSuppliers()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar fornecedor.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/suppliers/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar fornecedor.')
      invalidateClientData('/api/suppliers')
      await fetchSuppliers()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar fornecedor.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return suppliers.filter((s) => {
      if (categoryFilter !== 'all' && (s.category || '') !== categoryFilter) return false
      if (!q) return true
      return [s.supplier_name, s.category, s.phone, s.email, s.location, s.nuit]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [suppliers, search, categoryFilter])

  const stats = useMemo(() => {
    let totalSpent = 0
    let totalOrders = 0
    for (const s of suppliers) {
      totalSpent += Number(s.total_spent || 0)
      totalOrders += Number(s.purchases_count || 0)
    }
    return { count: suppliers.length, totalSpent, totalOrders }
  }, [suppliers])

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/modules/purchases"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Compras
          </Link>
          <PageHeader
            title="Fornecedores"
            description="Cadastre os fornecedores da exploração e acompanhe os volumes comprados."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo fornecedor
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Fornecedores cadastrados</span>
            <Truck className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.count}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Compras / custos associados</span>
            <ShoppingCart className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{stats.totalOrders}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Volume acumulado</span>
            <Wallet className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-xl font-bold text-[#34472D]">
            MZN {stats.totalSpent.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
            placeholder="Pesquisar por nome, telefone, NUIT ou localização..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filtrar por categoria"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary"
        >
          <option value="all">Todas as categorias</option>
          {SUPPLIER_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card text-sm text-[#737B72]">
          A carregar fornecedores…
        </div>
      ) : filteredSuppliers.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#E5E8E2] bg-white px-6 py-12 text-center shadow-sm">
          <Truck className="mx-auto h-8 w-8 text-[#737B72]" />
          <p className="mt-2 font-semibold text-[#34472D]">Sem fornecedores registados</p>
          <p className="mt-1 text-sm text-[#737B72]">
            Clique em &ldquo;Novo fornecedor&rdquo; para cadastrar os parceiros de ração, pintos, vacinas e insumos.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSuppliers.map((s) => (
            <article key={s.id} className="rounded-[20px] border border-[#E5E8E2] bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-bold text-[#292F29]">{s.supplier_name}</h2>
                  {s.category && (
                    <span className="mt-1 inline-flex rounded-full bg-[#EDF2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#292F29]">
                      {s.category}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(s)}
                    title="Editar fornecedor"
                    className="rounded-lg p-1.5 text-[#34472D] hover:bg-[#EDF2E8]"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId(s.id)}
                    title="Eliminar fornecedor"
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-1 text-xs text-[#737B72]">
                {s.phone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#34472D]" />
                    {s.phone}
                  </p>
                )}
                {s.email && (
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#34472D]" />
                    {s.email}
                  </p>
                )}
                {s.location && (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#34472D]" />
                    {s.location}
                  </p>
                )}
                {s.nuit && <p>NUIT: {s.nuit}</p>}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#EDF2E8] pt-3 text-xs">
                <span className="text-[#737B72]">{s.purchases_count || 0} movimento(s)</span>
                <strong className="text-[#34472D]">
                  MZN {Number(s.total_spent || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar fornecedor' : 'Novo fornecedor'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Registe contactos e categoria de fornecimento para agilizar as compras.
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
                  Nome do fornecedor
                  <input
                    type="text"
                    required
                    value={form.supplier_name}
                    onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))}
                    placeholder="Ex: Higest, AgroPoultry Lda..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Categoria principal
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Telefone
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+258 84 ..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Email
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="vendas@fornecedor.co.mz"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Localização / Endereço
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="Matola, Maputo, Beira..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  NUIT (opcional)
                  <input
                    type="text"
                    value={form.nuit}
                    onChange={(e) => setForm((f) => ({ ...f, nuit: e.target.value }))}
                    placeholder="400..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Notas
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Prazo de entrega, condições de pagamento..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar fornecedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar fornecedor"
        message="Tem certeza que deseja eliminar este fornecedor?"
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
