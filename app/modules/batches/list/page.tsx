'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Plus, Filter } from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { GeneticPreview } from '@/components/batches/genetic-badge'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { birdTypeLabel, formatAge, formatDate, formatNumber, statusClass, statusLabel } from '@/lib/batches/labels'

interface Batch {
  id: string
  batch_code: string
  bird_type: string
  birds_count: number
  alive_count?: number
  mortality_rate?: number
  age_days?: number | null
  status: string
  start_date: string
  genetics?: string
}

interface GeneticCatalogItem {
  genetic_name: string
  bird_type?: string | null
  category?: string | null
  bird_image_url?: string | null
  egg_image_url?: string | null
  egg_type?: string | null
}

export default function BatchesListPage() {
  const [batches, setBatches] = useState<Batch[]>([])
  const [geneticsMap, setGeneticsMap] = useState<Map<string, GeneticCatalogItem>>(new Map())
  const [filteredBatches, setFilteredBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [actionError, setActionError] = useState('')

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [dateStartFilter, setDateStartFilter] = useState<string>('')
  const [dateEndFilter, setDateEndFilter] = useState<string>('')
  const [birdTypeFilter, setBirdTypeFilter] = useState<string>('all')

  useEffect(() => {
    fetchBatches()
    getClientJson<unknown>('/api/genetics?all=1')
      .then((data) => {
        if (!Array.isArray(data)) return
        const map = new Map<string, GeneticCatalogItem>()
        for (const item of data as GeneticCatalogItem[]) {
          if (item?.genetic_name) map.set(item.genetic_name.trim().toLowerCase(), item)
        }
        setGeneticsMap(map)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    let filtered = batches

    if (statusFilter !== 'all') filtered = filtered.filter(b => b.status === statusFilter)
    if (birdTypeFilter !== 'all') filtered = filtered.filter(b => b.bird_type === birdTypeFilter)
    if (dateStartFilter) filtered = filtered.filter(b => b.start_date.slice(0, 10) >= dateStartFilter)
    if (dateEndFilter) filtered = filtered.filter(b => b.start_date.slice(0, 10) <= dateEndFilter)

    setFilteredBatches(filtered)
  }, [batches, statusFilter, dateStartFilter, dateEndFilter, birdTypeFilter])

  const kpis = useMemo(() => {
    const active = batches.filter(b => b.status === 'active')
    const alive = active.reduce((sum, b) => sum + (b.alive_count ?? b.birds_count), 0)
    const initial = active.reduce((sum, b) => sum + b.birds_count, 0)
    const lost = initial - alive
    return {
      activeCount: active.length,
      alive,
      mortality: initial > 0 ? Math.round((lost / initial) * 10000) / 100 : 0,
    }
  }, [batches])

  async function fetchBatches(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true); else setLoading(true)
      const data: unknown = await getClientJson(pagedEndpoint('/api/batches', offset))
      if (Array.isArray(data)) {
        setBatches((current) => append ? [...current, ...data] : data)
        setHasMore(data.length === CLIENT_PAGE_SIZE)
        setActionError('')
      } else {
        console.error('[v0] API response is not an array:', data)
        const message = (data as { error?: string } | null)?.error
        setActionError(message || 'Não foi possível carregar os lotes.')
        setBatches([])
      }
    } catch (error) {
      console.error('[v0] Error fetching batches:', error)
      setActionError(error instanceof Error ? error.message : 'Não foi possível carregar os lotes.')
      setBatches([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return

    try {
      setIsDeleting(true)
      const response = await fetch(`/api/batches/${deleteId}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        setActionError(data.error || 'Não foi possível apagar o lote.')
        setDeleteId(null)
        return
      }
      setActionError('')
      invalidateClientData('/api/batches')
      await fetchBatches()
      setDeleteId(null)
    } catch (error) {
      console.error('[v0] Error deleting batch:', error)
      setActionError('Erro ao apagar o lote. Tente novamente.')
      setDeleteId(null)
    } finally {
      setIsDeleting(false)
    }
  }

  function handleEdit(id: string) {
    window.location.href = `/modules/batches/${id}/edit`
  }

  const columns = [
    { key: 'batch_code', label: 'Código do Lote', render: (v: string, row: Batch) => (
      <Link href={`/modules/batches/${row.id}`} className="font-semibold text-[#292F29] underline-offset-2 hover:text-[#34472D] hover:underline">{v}</Link>
    ) },
    { key: 'bird_type', label: 'Tipo de Ave', render: (v: string) => birdTypeLabel(v) },
    { key: 'alive_count', label: 'Aves vivas', render: (_v: number, row: Batch) => (
      <span>
        <strong>{formatNumber(row.alive_count ?? row.birds_count)}</strong>
        <span className="text-[#737B72]"> / {formatNumber(row.birds_count)}</span>
      </span>
    ) },
    { key: 'age_days', label: 'Idade', render: (v: number | null) => formatAge(v) },
    { key: 'mortality_rate', label: 'Mortalidade', render: (v: number | undefined) => (
      <span className={(v ?? 0) >= 5 ? 'font-semibold text-red-700' : ''}>{(v ?? 0).toLocaleString('pt-MZ')}%</span>
    ) },
    { key: 'genetics', label: 'Genética', render: (v: string | undefined, row: Batch) => {
      if (!v) return <span className="text-[#737B72]">—</span>
      const info = geneticsMap.get(v.trim().toLowerCase())
      return (
        <GeneticPreview
          name={v}
          birdType={info?.bird_type ?? row.bird_type}
          category={info?.category}
          birdImageUrl={info?.bird_image_url}
          eggImageUrl={info?.egg_image_url}
          eggType={info?.egg_type}
          compact
        />
      )
    } },
    { key: 'status', label: 'Status', render: (v: string) => (
      <span className={`px-2 py-1 rounded text-xs font-semibold ${statusClass(v)}`}>{statusLabel(v)}</span>
    ) },
    { key: 'start_date', label: 'Data Início', render: (v: string) => formatDate(v) },
    { key: 'id', label: 'Registos', render: (_v: string, row: Batch) => (
      <Link href={`/modules/batches/${row.id}/registos`} className="font-semibold text-[#34472D] underline-offset-2 hover:underline">Registos</Link>
    ) },
  ]

  return (
    <div className="space-y-4 sm:space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0">
        <PageHeader
          title="Gestão de Lotes"
          description="Visualizar e gerenciar todos os lotes do seu galpão"
        />
        <Link
          href="/modules/batches/create"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:w-auto sm:justify-start"
        >
          <Plus className="w-4 h-4" />
          Novo Lote
        </Link>
      </div>

      {actionError && (
        <div className="flex items-start justify-between gap-3 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="font-semibold underline">Fechar</button>
        </div>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Lotes ativos</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#292F29]">{formatNumber(kpis.activeCount)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Aves vivas (lotes ativos)</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#292F29]">{formatNumber(kpis.alive)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Mortalidade acumulada</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#292F29]">{kpis.mortality.toLocaleString('pt-MZ')}%</p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-xl border border-[#E5E8E2] bg-white p-4 sm:space-y-0">
        <div className="mb-3 flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#637C45]" />
          <span className="text-sm font-semibold text-[#292F29]">Filtros</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#292F29] mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E8E2] rounded text-sm text-[#292F29] bg-white hover:border-[#A8B69B] transition-colors"
            >
              <option value="all">Todos</option>
              <option value="active">Ativo</option>
              <option value="finished">Finalizado</option>
              <option value="ended">Culminado</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#292F29] mb-1">Tipo de Ave</label>
            <select
              value={birdTypeFilter}
              onChange={(e) => setBirdTypeFilter(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E8E2] rounded text-sm text-[#292F29] bg-white hover:border-[#A8B69B] transition-colors"
            >
              <option value="all">Todos</option>
              <option value="layers">Postura</option>
              <option value="broilers">Corte</option>
              <option value="breeders">Reprodução</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#292F29] mb-1">Data Início</label>
            <input
              type="date"
              value={dateStartFilter}
              onChange={(e) => setDateStartFilter(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E8E2] rounded text-sm text-[#292F29] bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#292F29] mb-1">Data Fim</label>
            <input
              type="date"
              value={dateEndFilter}
              onChange={(e) => setDateEndFilter(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E8E2] rounded text-sm text-[#292F29] bg-white"
            />
          </div>
        </div>

        <div className="flex justify-end mt-3">
          <button
            onClick={() => {
              setStatusFilter('all')
              setBirdTypeFilter('all')
              setDateStartFilter('')
              setDateEndFilter('')
            }}
            className="text-xs text-[#737B72] hover:text-[#292F29] transition-colors underline"
          >
            Limpar Filtros
          </button>
        </div>
      </div>

      <CRUDTable
        columns={columns}
        data={filteredBatches}
        onEdit={handleEdit}
        onDelete={(id) => setDeleteId(id)}
        loading={loading}
      />
      {hasMore && <div className="flex justify-center"><button onClick={() => void fetchBatches(batches.length, true)} disabled={loadingMore} className="rounded-lg border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar mais lotes'}</button></div>}

      {filteredBatches.length === 0 && !loading && (
        <div className="text-center py-8">
          <p className="text-[#737B72] text-sm">Nenhum lote encontrado com os filtros selecionados</p>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Apagar Lote"
        message="Só é possível apagar lotes sem registos associados (produção, sanidade, custos, baixas...). Para guardar o histórico, abra o lote e use «Terminar lote». Deseja tentar apagar?"
        confirmText="Apagar"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}