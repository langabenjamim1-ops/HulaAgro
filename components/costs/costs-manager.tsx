'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Calculator,
  ChevronLeft,
  HeartPulse,
  Layers,
  Plus,
  Search,
  Skull,
  Wallet,
  Wheat,
  Wrench,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'

export type CostsScope = 'all' | 'feed' | 'health' | 'operational'

interface CostRecord {
  id: string
  batch_id?: string | null
  batch_code?: string | null
  record_date: string
  cost_type: string
  description?: string | null
  amount: number
  currency?: string | null
  supplier_name?: string | null
  notes?: string | null
}

interface BatchOption {
  id: string
  batch_code: string
}

interface FormState {
  batch_id: string
  record_date: string
  cost_type: string
  description: string
  supplier_name: string
  amount: string
  currency: string
  notes: string
}

const COST_CATEGORIES: Record<string, { label: string; badgeClass: string; suggestions?: string[] }> = {
  feed: {
    label: 'Ração e Nutrição',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    suggestions: ['Ração inicial (pré-inicial/inicial)', 'Ração de crescimento / engorda', 'Ração de postura', 'Suplemento mineral / calcário'],
  },
  chicks: {
    label: 'Aquisição de Pintos / Aves',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    suggestions: ['Compra de pintos de 1 dia', 'Compra de frangas de reposição', 'Transporte de pintos do incubatório'],
  },
  health: {
    label: 'Saúde / Veterinária',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    suggestions: ['Compra de vacinas', 'Compra de medicamentos e vitaminas', 'Consulta / assistência veterinária', 'Análises laboratoriais'],
  },
  cleaning: {
    label: 'Limpeza e Biossegurança',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    suggestions: ['Desinfeção completa do galpão (vazio sanitário)', 'Compra de desinfetante, detergente e cal', 'Controlo de roedores e pragas', 'Limpeza de caixas d’água e bebedouros'],
  },
  bedding: {
    label: 'Cama de Aviário',
    badgeClass: 'bg-lime-50 text-lime-800 border-lime-200',
    suggestions: ['Compra de casca de arroz', 'Compra de maravalha / serrim', 'Reposição de cama húmida', 'Remoção e destino da cama usada'],
  },
  fuel_supplies: {
    label: 'Abastecimentos e Combustível',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    suggestions: ['Gasóleo para gerador', 'Gás para aquecimento / campânulas', 'Abastecimento de viatura da exploração', 'Óleos e lubrificantes'],
  },
  deliveries: {
    label: 'Entregas aos Clientes',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    suggestions: ['Entrega de ovos a clientes', 'Entrega de frangos vivos / abatidos', 'Frete / aluguer de transporte', 'Portagens e despesas de rota'],
  },
  packaging: {
    label: 'Embalagens e Materiais',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    suggestions: ['Tabuleiros / cuvetes para ovos', 'Caixas de cartão e fita adesiva', 'Sacos para ração / esterco', 'Etiquetas e selos'],
  },
  utilities: {
    label: 'Energia e Água',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    suggestions: ['Fatura de energia elétrica (EDM)', 'Recarga de energia pré-paga (Credelec)', 'Abastecimento de água / furo'],
  },
  labor: {
    label: 'Mão de Obra',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    suggestions: ['Salários da equipa do aviário', 'Trabalhadores eventuais (carga/limpeza)', 'Alimentação e transporte da equipa'],
  },
  maintenance: {
    label: 'Manutenção e Reparações',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    suggestions: ['Reparação de bebedouros / comedouros', 'Manutenção de cortinas e telas', 'Reparação de exaustores / ventiladores', 'Manutenção do gerador / bomba de água', 'Reparação de cobertura / telhado'],
  },
  operational: {
    label: 'Outros Operacionais',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    suggestions: ['Material de escritório / registos', 'Comunicações e internet', 'Taxas e licenças operacionais'],
  },
  medicine: {
    label: 'Medicamentos',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  other: {
    label: 'Diversos',
    badgeClass: 'bg-slate-50 text-slate-600 border-slate-200',
  },
}

const SCOPE_META: Record<CostsScope, { title: string; description: string; defaultType: string }> = {
  all: {
    title: 'Custos',
    description: 'Controle despesas operacionais, ração, sanidade e custos por lote em MZN.',
    defaultType: 'operational',
  },
  feed: {
    title: 'Custos de ração',
    description: 'Registe e acompanhe despesas com ração e nutrição dos lotes.',
    defaultType: 'feed',
  },
  health: {
    title: 'Custos de saúde',
    description: 'Registe despesas sanitárias com vacinas, medicamentos e assistência veterinária.',
    defaultType: 'health',
  },
  operational: {
    title: 'Custos operacionais',
    description: 'Registe despesas operacionais, energia, água, mão de obra e manutenção.',
    defaultType: 'operational',
  },
}

function emptyForm(defaultType: string): FormState {
  return {
    batch_id: '',
    record_date: new Date().toISOString().slice(0, 10),
    cost_type: defaultType,
    description: '',
    supplier_name: '',
    amount: '',
    currency: 'MZN',
    notes: '',
  }
}

function formatMoney(value: number, currency = 'MZN') {
  return `${currency} ${Number(value || 0).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export default function CostsManager({ scope = 'all' }: { scope?: CostsScope }) {
  const meta = SCOPE_META[scope]
  const [records, setRecords] = useState<CostRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [batchFilter, setBatchFilter] = useState<string>('all')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(() => emptyForm(meta.defaultType))
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void Promise.all([fetchRecords(), fetchBatches()])
  }, [scope])

  async function fetchBatches() {
    const data = await getClientJson<BatchOption[]>('/api/batches').catch(() => [])
    if (Array.isArray(data)) {
      setBatches(data.map((b) => ({ id: b.id, batch_code: b.batch_code })))
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const base =
        scope === 'all'
          ? '/api/costs'
          : scope === 'operational'
            ? '/api/costs?cost_group=operational'
            : `/api/costs?cost_type=${scope}`
      const data: unknown = await getClientJson(pagedEndpoint(base, offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os custos.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm(meta.defaultType))
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const record = records.find((item) => item.id === id)
    if (!record) return
    setEditingId(id)
    setForm({
      batch_id: record.batch_id || '',
      record_date: record.record_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      cost_type: record.cost_type || meta.defaultType,
      description: record.description || '',
      supplier_name: record.supplier_name || '',
      amount: String(record.amount ?? ''),
      currency: record.currency || 'MZN',
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError('Indique um valor válido igual ou maior que 0.')
      return
    }
    if (!form.cost_type) {
      setFormError('Selecione a categoria de custo.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/costs/${editingId}` : '/api/costs'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          record_date: form.record_date,
          cost_type: form.cost_type,
          description: form.description.trim() || null,
          supplier_name: form.supplier_name.trim() || null,
          amount,
          currency: form.currency || 'MZN',
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível guardar o custo.')

      invalidateClientData('/api/costs')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar custo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/costs/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar custo.')
      invalidateClientData('/api/costs')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar custo.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (scope === 'all' && typeFilter !== 'all' && record.cost_type !== typeFilter) return false
      if (batchFilter !== 'all' && (record.batch_id || '') !== batchFilter) return false
      if (dateStart && record.record_date < dateStart) return false
      if (dateEnd && record.record_date > dateEnd) return false
      if (!q) return true
      return [
        record.description,
        record.supplier_name,
        record.batch_code,
        record.notes,
        COST_CATEGORIES[record.cost_type]?.label,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, scope, typeFilter, batchFilter, dateStart, dateEnd, search])

  const stats = useMemo(() => {
    let totalAmount = 0
    let feedAmount = 0
    const batchIds = new Set<string>()
    for (const r of filteredRecords) {
      const val = Number(r.amount || 0)
      totalAmount += val
      if (r.cost_type === 'feed') feedAmount += val
      if (r.batch_id) batchIds.add(r.batch_id)
    }
    const avg = filteredRecords.length ? totalAmount / filteredRecords.length : 0
    return {
      count: filteredRecords.length,
      totalAmount,
      avg,
      feedAmount,
      batchesCount: batchIds.size,
    }
  }, [filteredRecords])

  const columns = [
    {
      key: 'record_date',
      label: 'Data',
      render: (v: string) => (
        <span className="whitespace-nowrap tabular-nums text-[#737B72]">
          {v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'}
        </span>
      ),
    },
    {
      key: 'cost_type',
      label: 'Categoria',
      render: (value: string) => {
        const cat = COST_CATEGORIES[value] || {
          label: value || 'Outro',
          badgeClass: 'bg-[#F8F9F6] text-[#292F29] border-[#E5E8E2]',
        }
        return (
          <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cat.badgeClass}`}>
            {cat.label}
          </span>
        )
      },
    },
    {
      key: 'batch_code',
      label: 'Lote',
      render: (v: string | null) => <span className="font-medium text-[#292F29]">{v || 'Geral'}</span>,
    },
    {
      key: 'description',
      label: 'Descrição',
      render: (value: string | null, row: CostRecord) => (
        <div>
          <p className="font-medium text-[#292F29]">{value || '—'}</p>
          {row.supplier_name && <p className="text-xs text-[#737B72]">Forn.: {row.supplier_name}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Valor',
      align: 'right' as const,
      render: (v: number, row: CostRecord) => (
        <strong className="whitespace-nowrap font-semibold tabular-nums text-[#292F29]">
          {formatMoney(v, row.currency || 'MZN')}
        </strong>
      ),
    },
  ]

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {scope !== 'all' && (
            <Link
              href="/modules/costs"
              className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar para Custos
            </Link>
          )}
          <PageHeader title={meta.title} description={meta.description} />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Novo custo
        </button>
      </div>

      <div className="rounded-xl border border-[#34472D]/20 bg-[#EDF2E8]/50 px-4 py-2.5 text-xs text-[#292F29]">
        <strong>Custos vs Compras:</strong> aqui acompanhe as despesas operacionais que entram no cálculo de margem e resultado dos lotes. Encomendas, fornecedores e receção de stock ficam em{' '}
        <Link href="/modules/purchases" className="font-semibold text-[#34472D] underline">Compras</Link>.
      </div>

      {/* Navegação entre áreas de Custos */}
      <nav aria-label="Áreas de Custos" className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E8E2] bg-white p-1 text-xs">
        <Link
          href="/modules/costs"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
            scope === 'all' ? 'bg-primary text-white' : 'text-[#737B72] hover:bg-[#EDF2E8] hover:text-[#292F29]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Todos
        </Link>
        <Link
          href="/modules/costs/feed"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
            scope === 'feed' ? 'bg-primary text-white' : 'text-[#737B72] hover:bg-[#EDF2E8] hover:text-[#292F29]'
          }`}
        >
          <Wheat className="h-3.5 w-3.5" />
          Ração
        </Link>
        <Link
          href="/modules/costs/health"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
            scope === 'health' ? 'bg-primary text-white' : 'text-[#737B72] hover:bg-[#EDF2E8] hover:text-[#292F29]'
          }`}
        >
          <HeartPulse className="h-3.5 w-3.5" />
          Saúde
        </Link>
        <Link
          href="/modules/costs/operational"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
            scope === 'operational' ? 'bg-primary text-white' : 'text-[#737B72] hover:bg-[#EDF2E8] hover:text-[#292F29]'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          Operacionais
        </Link>
        <Link
          href="/modules/costs/losses"
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-[#C65353] transition-colors hover:bg-[#FBF2F1]"
        >
          <Skull className="h-3.5 w-3.5" />
          Perdas e mortalidade
        </Link>
      </nav>

      {/* KPIs com hierarquia financeira */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#34472D]/20 bg-[#EDF2E8]/55 p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#34472D]">
            <span>Total gasto</span>
            <Wallet className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 truncate text-2xl font-semibold tabular-nums text-[#292F29]">{formatMoney(stats.totalAmount)}</p>
          <p className="mt-1 text-xs text-[#737B72]">Soma dos registos filtrados</p>
        </div>
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#737B72]">
            <span>Registos</span>
            <Activity className="h-4 w-4 text-[#737B72]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#292F29]">{stats.count}</p>
          <p className="mt-1 text-xs text-[#737B72]">Lançamentos no filtro atual</p>
        </div>
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#737B72]">
            <span>Média / registo</span>
            <Calculator className="h-4 w-4 text-[#737B72]" />
          </div>
          <p className="mt-2 truncate text-xl font-semibold tabular-nums text-[#292F29]">{formatMoney(stats.avg)}</p>
          <p className="mt-1 text-xs text-[#737B72]">Valor médio por lançamento</p>
        </div>
        <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#737B72]">
            <span>{scope === 'all' ? 'Em ração' : 'Lotes com custo'}</span>
            {scope === 'all' ? (
              <Wheat className="h-4 w-4 text-[#737B72]" />
            ) : (
              <Layers className="h-4 w-4 text-[#737B72]" />
            )}
          </div>
          <p className="mt-2 truncate text-xl font-semibold tabular-nums text-[#292F29]">
            {scope === 'all' ? formatMoney(stats.feedAmount) : stats.batchesCount}
          </p>
          <p className="mt-1 text-xs text-[#737B72]">
            {scope === 'all' && stats.totalAmount > 0
              ? `${Math.round((stats.feedAmount / stats.totalAmount) * 100)}% do total gasto`
              : scope === 'all'
                ? 'Sem registos de ração'
                : 'Lotes distintos associados'}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E5E8E2] bg-white p-3 md:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar descrição, fornecedor ou lote..."
            className="h-9 w-full rounded-lg border border-[#E5E8E2] bg-white pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        {scope === 'all' && (
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filtrar por categoria"
            className="h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm text-[#292F29] outline-none focus:border-primary"
          >
            <option value="all">Todas as categorias</option>
            {Object.entries(COST_CATEGORIES).map(([k, c]) => (
              <option key={k} value={k}>
                {c.label}
              </option>
            ))}
          </select>
        )}
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filtrar por lote"
          className="h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm text-[#292F29] outline-none focus:border-primary"
        >
          <option value="all">Todos os lotes</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.batch_code}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            aria-label="Data inicial"
            className="h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-2.5 text-xs tabular-nums text-[#292F29] outline-none focus:border-primary"
          />
          <input
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            aria-label="Data final"
            className="h-9 w-full rounded-lg border border-[#E5E8E2] bg-white px-2.5 text-xs tabular-nums text-[#292F29] outline-none focus:border-primary"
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
            onClick={() => void fetchRecords(records.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar custos anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Custo */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? 'Editar registo de custo' : 'Novo registo de custo'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Associe o custo a um lote ou registe como despesa geral da exploração.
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
                  Data
                  <input
                    type="date"
                    required
                    value={form.record_date}
                    onChange={(e) => setForm((f) => ({ ...f, record_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Categoria
                  <select
                    value={form.cost_type}
                    onChange={(e) => setForm((f) => ({ ...f, cost_type: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(COST_CATEGORIES).map(([k, c]) => (
                      <option key={k} value={k}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Lote associado
                  <select
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Geral da exploração</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29] sm:col-span-2">
                  Descrição
                  <input
                    type="text"
                    required
                    list="cost-description-suggestions"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Escolha uma sugestão ou escreva a descrição..."
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <datalist id="cost-description-suggestions">
                    {(COST_CATEGORIES[form.cost_type]?.suggestions || []).map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Valor (MZN)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="0.00"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Fornecedor (opcional)
                <input
                  type="text"
                  value={form.supplier_name}
                  onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))}
                  placeholder="Nome do fornecedor ou prestador"
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Notas
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Número de fatura, referência de pagamento..."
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
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar custo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar registo de custo"
        message="Tem certeza que deseja eliminar este registo de custo? Esta ação não pode ser desfeita."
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
