'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  ChevronLeft,
  Clock3,
  PackageCheck,
  Search,
  ShoppingCart,
  Truck,
  XCircle,
} from 'lucide-react'
import PageHeader from '@/components/common/page-header'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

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

const STATUS_META: Record<PurchaseStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pendente', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  ordered: { label: 'Encomendada', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  received: { label: 'Recebida', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelada', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
}

export default function PurchaseManagementPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all')
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  useEffect(() => {
    void fetchPurchases()
  }, [])

  async function fetchPurchases() {
    try {
      setLoading(true)
      setError('')
      const data = await getClientJson<Purchase[]>('/api/purchases')
      setPurchases(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar encomendas.')
      setPurchases([])
    } finally {
      setLoading(false)
    }
  }

  async function updateStatus(purchase: Purchase, nextStatus: PurchaseStatus) {
    try {
      setUpdatingId(purchase.id)
      const today = new Date().toISOString().slice(0, 10)
      const response = await fetch(`/api/purchases/${purchase.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchase_date: purchase.purchase_date,
          supplier_name: purchase.supplier_name,
          product_type: purchase.product_type,
          quantity: purchase.quantity,
          unit: purchase.unit || 'un',
          unit_cost: purchase.unit_cost ?? 0,
          total_cost: purchase.total_cost ?? 0,
          currency: purchase.currency || 'MZN',
          delivery_date: nextStatus === 'received' ? purchase.delivery_date || today : purchase.delivery_date || null,
          status: nextStatus,
          notes: purchase.notes || null,
        }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload?.error || 'Não foi possível atualizar o estado.')
      }
      invalidateClientData('/api/purchases')
      await fetchPurchases()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar encomenda.')
    } finally {
      setUpdatingId(null)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return purchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (!q) return true
      return [p.supplier_name, p.product_type, p.notes].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [purchases, search, statusFilter])

  const counts = useMemo(() => {
    const c = { pending: 0, ordered: 0, received: 0, cancelled: 0 }
    for (const p of purchases) {
      if (p.status in c) c[p.status] += 1
    }
    return c
  }, [purchases])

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
            title="Gestão de compras"
            description="Acompanhe o fluxo de encomendas (pendentes, encomendadas, recebidas) e confirme receções."
          />
        </div>
        <Link
          href="/modules/purchases"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover sm:w-auto"
        >
          <ShoppingCart className="h-4 w-4" />
          Registar / Editar em Compras
        </Link>
      </div>

      {/* Cartões por estado */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
          className={`rounded-[20px] border p-4 text-left shadow-card transition-colors ${
            statusFilter === 'pending' ? 'border-amber-400 bg-amber-50/40' : 'border-transparent bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Pendentes</span>
            <Clock3 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{counts.pending}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'ordered' ? 'all' : 'ordered')}
          className={`rounded-[20px] border p-4 text-left shadow-card transition-colors ${
            statusFilter === 'ordered' ? 'border-sky-400 bg-sky-50/40' : 'border-transparent bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Encomendadas</span>
            <Truck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-700">{counts.ordered}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'received' ? 'all' : 'received')}
          className={`rounded-[20px] border p-4 text-left shadow-card transition-colors ${
            statusFilter === 'received' ? 'border-emerald-400 bg-emerald-50/40' : 'border-transparent bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Recebidas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{counts.received}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'cancelled' ? 'all' : 'cancelled')}
          className={`rounded-[20px] border p-4 text-left shadow-card transition-colors ${
            statusFilter === 'cancelled' ? 'border-slate-400 bg-slate-50' : 'border-transparent bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Canceladas</span>
            <XCircle className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-600">{counts.cancelled}</p>
        </button>
      </div>

      {/* Pesquisa */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar fornecedor ou produto..."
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
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card text-sm text-[#737B72]">
          A carregar encomendas…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#E5E8E2] bg-white px-6 py-12 text-center shadow-sm">
          <PackageCheck className="mx-auto h-8 w-8 text-[#737B72]" />
          <p className="mt-2 font-semibold text-[#34472D]">Sem compras para gerir</p>
          <p className="mt-1 text-sm text-[#737B72]">
            Registe uma compra em Compras para acompanhar aqui o estado de encomenda e receção.
          </p>
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[20px] bg-white shadow-card">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[720px] font-sans text-sm">
              <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#737B72]">Data</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#737B72]">Fornecedor</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#737B72]">Produto</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#737B72]">Total</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#737B72]">Estado</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#737B72]">Ações rápidas</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const meta = STATUS_META[p.status] || STATUS_META.pending
                  const busy = updatingId === p.id
                  return (
                    <tr key={p.id} className="border-b border-[#E5E8E2] last:border-0 hover:bg-[#EDF2E8]">
                      <td className="px-5 py-3.5 text-[#292F29]">
                        {p.purchase_date ? new Date(`${p.purchase_date.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#292F29]">{p.supplier_name}</td>
                      <td className="px-5 py-3.5 text-[#292F29]">
                        {p.product_type} ({p.quantity} {p.unit || 'un'})
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#292F29]">
                        {p.currency || 'MZN'} {Number(p.total_cost || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updateStatus(p, 'ordered')}
                              className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                            >
                              Encomendar
                            </button>
                          )}
                          {(p.status === 'pending' || p.status === 'ordered') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updateStatus(p, 'received')}
                              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              Confirmar receção
                            </button>
                          )}
                          {p.status !== 'cancelled' && p.status !== 'received' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updateStatus(p, 'cancelled')}
                              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 disabled:opacity-50"
                            >
                              Cancelar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
