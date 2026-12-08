'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  BarChart3,
  Bird,
  ChevronLeft,
  Dna,
  Egg,
  GitCompareArrows,
  Scale,
  Skull,
  Wallet,
  Wheat,
} from 'lucide-react'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, pagedEndpoint } from '@/lib/client-data'

interface BatchRow {
  id: string
  batch_code: string
  bird_type: string
  genetics?: string | null
  birds_count: number
  alive_count?: number
  mortality_total?: number
  mortality_rate?: number
  age_days?: number | null
  status: string
}

interface ProductionRow {
  batch_id?: string | null
  record_date?: string | null
  eggs_produced?: number | null
  broken_eggs?: number | null
  feed_consumption?: number | null
  average_weight?: number | null
  mortality_count?: number | null
}

interface CostRow {
  batch_id?: string | null
  record_date?: string | null
  amount?: number | null
}

const BIRD_TYPE_LABELS: Record<string, string> = {
  layers: 'Poedeiras',
  broilers: 'Frangos de corte',
  breeders: 'Reprodutoras',
}

async function loadAll<T>(endpoint: string): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; offset < CLIENT_PAGE_SIZE * 10; offset += CLIENT_PAGE_SIZE) {
    const page: unknown = await getClientJson(pagedEndpoint(endpoint, offset))
    if (!Array.isArray(page)) break
    rows.push(...(page as T[]))
    if (page.length < CLIENT_PAGE_SIZE) break
  }
  return rows
}

export default function KPIsPage() {
  const [batches, setBatches] = useState<BatchRow[]>([])
  const [production, setProduction] = useState<ProductionRow[]>([])
  const [costs, setCosts] = useState<CostRow[]>([])
  const [daysFilter, setDaysFilter] = useState<'7' | '30' | '90' | 'all'>('30')
  const [batchFilter, setBatchFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError('')
        const [b, p, c] = await Promise.all([
          loadAll<BatchRow>('/api/batches'),
          loadAll<ProductionRow>('/api/production'),
          loadAll<CostRow>('/api/costs').catch(() => []),
        ])
        if (cancelled) return
        setBatches(b)
        setProduction(p)
        setCosts(c)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar KPIs zootécnicos.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const cutoffDate = useMemo(() => {
    if (daysFilter === 'all') return ''
    const d = new Date(Date.now() - (Number(daysFilter) - 1) * 86400000)
    return d.toISOString().slice(0, 10)
  }, [daysFilter])

  const selectedBatches = useMemo(
    () => (batchFilter === 'all' ? batches : batches.filter((b) => b.id === batchFilter)),
    [batches, batchFilter]
  )

  const filteredProd = useMemo(
    () =>
      production.filter((row) => {
        if (batchFilter !== 'all' && row.batch_id !== batchFilter) return false
        if (cutoffDate && row.record_date && row.record_date < cutoffDate) return false
        return true
      }),
    [production, batchFilter, cutoffDate]
  )

  const filteredCosts = useMemo(
    () =>
      costs.filter((row) => {
        if (batchFilter !== 'all' && row.batch_id !== batchFilter) return false
        if (cutoffDate && row.record_date && row.record_date < cutoffDate) return false
        return true
      }),
    [costs, batchFilter, cutoffDate]
  )

  const summary = useMemo(() => {
    let housed = 0
    let alive = 0
    let mortality = 0
    for (const b of selectedBatches) {
      housed += Number(b.birds_count || 0)
      alive += Number(b.alive_count ?? b.birds_count ?? 0)
      mortality += Number(b.mortality_total || 0)
    }

    let eggs = 0
    let broken = 0
    let feedKg = 0
    const weights: number[] = []
    for (const r of filteredProd) {
      eggs += Number(r.eggs_produced || 0)
      broken += Number(r.broken_eggs || 0)
      feedKg += Number(r.feed_consumption || 0)
      if (r.average_weight != null && Number(r.average_weight) > 0) weights.push(Number(r.average_weight))
    }

    const totalCost = filteredCosts.reduce((s, c) => s + Number(c.amount || 0), 0)
    const mortalityRate = housed > 0 ? Math.round((mortality / housed) * 10000) / 100 : 0
    const avgWeight = weights.length ? Math.round((weights.reduce((a, b) => a + b, 0) / weights.length) * 10) / 10 : null
    const brokenPct = eggs > 0 ? Math.round((broken / eggs) * 10000) / 100 : 0

    return { housed, alive, mortality, mortalityRate, eggs, brokenPct, feedKg, avgWeight, totalCost }
  }, [selectedBatches, filteredProd, filteredCosts])

  const rowsByBatch = useMemo(() => {
    const prodMap = new Map<string, { eggs: number; feedKg: number; latestWeight: number | null; latestDate: string }>()
    for (const r of filteredProd) {
      if (!r.batch_id) continue
      const cur = prodMap.get(r.batch_id) || { eggs: 0, feedKg: 0, latestWeight: null, latestDate: '' }
      cur.eggs += Number(r.eggs_produced || 0)
      cur.feedKg += Number(r.feed_consumption || 0)
      const d = r.record_date || ''
      if (r.average_weight != null && Number(r.average_weight) > 0 && d >= cur.latestDate) {
        cur.latestWeight = Number(r.average_weight)
        cur.latestDate = d
      }
      prodMap.set(r.batch_id, cur)
    }

    return selectedBatches.map((b) => {
      const p = prodMap.get(b.id) || { eggs: 0, feedKg: 0, latestWeight: null, latestDate: '' }
      return {
        ...b,
        eggs: p.eggs,
        feedKg: Math.round(p.feedKg * 10) / 10,
        latestWeight: p.latestWeight,
      }
    })
  }, [selectedBatches, filteredProd])

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/modules/analysis" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
            <ChevronLeft className="h-4 w-4" />
            Voltar para Análises
          </Link>
          <PageHeader
            title="KPIs zootécnicos"
            description="Indicadores consolidados de sobrevivência, postura, peso médio, consumo de ração e custos."
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={daysFilter}
            onChange={(e) => setDaysFilter(e.target.value as '7' | '30' | '90' | 'all')}
            aria-label="Período"
            className="h-10 rounded-xl border border-[#E3E9F5] bg-white px-3 text-sm text-[#3A4256] outline-none focus:border-primary"
          >
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="all">Todo o histórico</option>
          </select>
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            aria-label="Filtrar por lote"
            className="h-10 rounded-xl border border-[#E3E9F5] bg-white px-3 text-sm text-[#3A4256] outline-none focus:border-primary"
          >
            <option value="all">Todos os lotes</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batch_code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navegação rápida */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Outras análises:</span>
        <Link href="/modules/analysis/batch-comparison" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <GitCompareArrows className="h-3.5 w-3.5 text-[#2FB394]" />
          Comparar lotes
        </Link>
        <Link href="/modules/analysis/feed-comparison" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Wheat className="h-3.5 w-3.5 text-[#2FB394]" />
          Comparar rações
        </Link>
        <Link href="/modules/analysis/genetics-comparison" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <Dna className="h-3.5 w-3.5 text-[#2FB394]" />
          Comparar genéticas
        </Link>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {/* Grid de KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Aves vivas / Alojadas</span>
            <Bird className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">
            {loading ? '…' : `${summary.alive.toLocaleString('pt-MZ')} / ${summary.housed.toLocaleString('pt-MZ')}`}
          </p>
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Mortalidade acumulada</span>
            <Skull className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {loading ? '…' : `${summary.mortalityRate}% (${summary.mortality})`}
          </p>
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Ovos produzidos (período)</span>
            <Egg className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">
            {loading ? '…' : summary.eggs.toLocaleString('pt-MZ')}
          </p>
          {!loading && summary.eggs > 0 && (
            <p className="mt-0.5 text-xs text-[#6B7488]">Quebra: {summary.brokenPct}%</p>
          )}
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Peso médio (período)</span>
            <Scale className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">
            {loading ? '…' : summary.avgWeight != null ? `${summary.avgWeight.toLocaleString('pt-MZ')} g` : '—'}
          </p>
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Consumo de ração</span>
            <Wheat className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">
            {loading ? '…' : `${summary.feedKg.toLocaleString('pt-MZ', { maximumFractionDigits: 1 })} kg`}
          </p>
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Custos registados</span>
            <Wallet className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 truncate text-xl font-bold text-[#3A4256]">
            {loading ? '…' : `MZN ${summary.totalCost.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </p>
        </div>
      </div>

      {/* Tabela por lote */}
      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card text-sm text-[#6B7488]">
          A calcular indicadores por lote…
        </div>
      ) : rowsByBatch.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#E3E9F5] bg-white px-6 py-12 text-center shadow-sm">
          <BarChart3 className="mx-auto h-8 w-8 text-[#9AA4BA]" />
          <p className="mt-2 font-semibold text-[#2FB394]">Sem lotes para analisar</p>
          <p className="mt-1 text-sm text-[#6B7488]">Os KPIs zootécnicos aparecem assim que houver lotes e registos de produção.</p>
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[20px] bg-white shadow-card">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[760px] font-sans text-sm">
              <thead className="border-b border-[#E3E9F5] bg-[#EDF1FB]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Lote</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Tipo / Genética</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Idade</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Aves vivas</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Mortalidade</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Peso atual</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ovos (período)</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ração (kg)</th>
                </tr>
              </thead>
              <tbody>
                {rowsByBatch.map((b) => (
                  <tr key={b.id} className="border-b border-[#EDF1FB] last:border-0 hover:bg-[#F4F7FE]">
                    <td className="px-5 py-3.5 font-bold text-[#3A4256]">
                      <Link href={`/modules/batches/${b.id}`} className="hover:text-[#2FB394] hover:underline">
                        {b.batch_code}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-[#6B7488]">
                      {BIRD_TYPE_LABELS[b.bird_type] || b.bird_type}
                      {b.genetics ? ` · ${b.genetics}` : ''}
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{b.age_days != null ? `${b.age_days} d` : '—'}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-[#3A4256]">
                      {(b.alive_count ?? b.birds_count).toLocaleString('pt-MZ')}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className={`font-semibold ${(b.mortality_rate || 0) > 5 ? 'text-red-600' : 'text-emerald-700'}`}>
                        {b.mortality_rate ?? 0}%
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">
                      {b.latestWeight != null ? `${b.latestWeight.toLocaleString('pt-MZ')} g` : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{b.eggs.toLocaleString('pt-MZ')}</td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{b.feedKg.toLocaleString('pt-MZ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
