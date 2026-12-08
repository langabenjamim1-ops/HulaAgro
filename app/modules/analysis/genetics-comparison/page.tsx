'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { BarChart3, ChevronLeft, Dna, GitCompareArrows, Wheat } from 'lucide-react'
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
  status: string
}

interface ProductionRow {
  batch_id?: string | null
  eggs_produced?: number | null
  broken_eggs?: number | null
  feed_consumption?: number | null
  average_weight?: number | null
  record_date?: string | null
}

interface GeneticsGroup {
  genetics: string
  birdTypes: string[]
  batchesCount: number
  totalBirds: number
  aliveBirds: number
  mortalityTotal: number
  mortalityRate: number
  totalEggs: number
  totalFeedKg: number
  avgWeightG: number | null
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

export default function GeneticsComparisonPage() {
  const [batches, setBatches] = useState<BatchRow[]>([])
  const [production, setProduction] = useState<ProductionRow[]>([])
  const [birdTypeFilter, setBirdTypeFilter] = useState<'all' | 'layers' | 'broilers' | 'breeders'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError('')
        const [b, p] = await Promise.all([
          loadAll<BatchRow>('/api/batches'),
          loadAll<ProductionRow>('/api/production'),
        ])
        if (cancelled) return
        setBatches(b)
        setProduction(p)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar comparação genética.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const groups = useMemo<GeneticsGroup[]>(() => {
    const prodByBatch = new Map<string, { eggs: number; feed: number; weights: number[] }>()
    for (const row of production) {
      if (!row.batch_id) continue
      const cur = prodByBatch.get(row.batch_id) || { eggs: 0, feed: 0, weights: [] }
      cur.eggs += Number(row.eggs_produced || 0)
      cur.feed += Number(row.feed_consumption || 0)
      if (row.average_weight != null && Number(row.average_weight) > 0) {
        cur.weights.push(Number(row.average_weight))
      }
      prodByBatch.set(row.batch_id, cur)
    }

    const map = new Map<string, {
      genetics: string
      birdTypes: Set<string>
      batchesCount: number
      totalBirds: number
      aliveBirds: number
      mortalityTotal: number
      totalEggs: number
      totalFeedKg: number
      weights: number[]
    }>()

    for (const batch of batches) {
      if (birdTypeFilter !== 'all' && batch.bird_type !== birdTypeFilter) continue
      const genetics = batch.genetics?.trim() || 'Sem genética definida'
      const cur = map.get(genetics) || {
        genetics,
        birdTypes: new Set<string>(),
        batchesCount: 0,
        totalBirds: 0,
        aliveBirds: 0,
        mortalityTotal: 0,
        totalEggs: 0,
        totalFeedKg: 0,
        weights: [],
      }
      cur.batchesCount += 1
      cur.birdTypes.add(BIRD_TYPE_LABELS[batch.bird_type] || batch.bird_type)
      cur.totalBirds += Number(batch.birds_count || 0)
      cur.aliveBirds += Number(batch.alive_count ?? batch.birds_count ?? 0)
      cur.mortalityTotal += Number(batch.mortality_total || 0)
      const p = prodByBatch.get(batch.id)
      if (p) {
        cur.totalEggs += p.eggs
        cur.totalFeedKg += p.feed
        cur.weights.push(...p.weights)
      }
      map.set(genetics, cur)
    }

    return Array.from(map.values())
      .map((g) => ({
        genetics: g.genetics,
        birdTypes: Array.from(g.birdTypes),
        batchesCount: g.batchesCount,
        totalBirds: g.totalBirds,
        aliveBirds: g.aliveBirds,
        mortalityTotal: g.mortalityTotal,
        mortalityRate: g.totalBirds > 0 ? Math.round((g.mortalityTotal / g.totalBirds) * 10000) / 100 : 0,
        totalEggs: g.totalEggs,
        totalFeedKg: Math.round(g.totalFeedKg * 10) / 10,
        avgWeightG: g.weights.length
          ? Math.round((g.weights.reduce((a, b) => a + b, 0) / g.weights.length) * 10) / 10
          : null,
      }))
      .sort((a, b) => b.totalBirds - a.totalBirds)
  }, [batches, production, birdTypeFilter])

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/modules/analysis" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
            <ChevronLeft className="h-4 w-4" />
            Voltar para Análises
          </Link>
          <PageHeader
            title="Comparação genética"
            description="Avalie lotes, sobrevivência, peso médio, consumo de ração e produção agrupados por linhagem genética."
          />
        </div>
        <select
          value={birdTypeFilter}
          onChange={(e) => setBirdTypeFilter(e.target.value as 'all' | 'layers' | 'broilers' | 'breeders')}
          aria-label="Filtrar por tipo de produção"
          className="h-10 rounded-xl border border-[#E3E9F5] bg-white px-3 text-sm text-[#3A4256] outline-none focus:border-primary"
        >
          <option value="all">Todos os tipos de ave</option>
          <option value="layers">Poedeiras</option>
          <option value="broilers">Frangos de corte</option>
          <option value="breeders">Reprodutoras</option>
        </select>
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
        <Link href="/modules/analysis/kpis" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] hover:bg-[#E3E9F5]">
          <BarChart3 className="h-3.5 w-3.5 text-[#2FB394]" />
          KPIs zootécnicos
        </Link>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card text-sm text-[#6B7488]">
          A calcular comparação por genética…
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#E3E9F5] bg-white px-6 py-12 text-center shadow-sm">
          <Dna className="mx-auto h-8 w-8 text-[#9AA4BA]" />
          <p className="mt-2 font-semibold text-[#2FB394]">Sem lotes para comparar por genética</p>
          <p className="mt-1 text-sm text-[#6B7488]">Registe lotes com a linhagem genética preenchida para ver os resultados aqui.</p>
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[20px] bg-white shadow-card">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[740px] font-sans text-sm">
              <thead className="border-b border-[#E3E9F5] bg-[#EDF1FB]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Genética</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">Tipo</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Lotes</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Aves alojadas</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Mortalidade</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Peso médio</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ovos prod.</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ração (kg)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.genetics} className="border-b border-[#EDF1FB] last:border-0 hover:bg-[#F4F7FE]">
                    <td className="px-5 py-3.5 font-bold text-[#3A4256]">{g.genetics}</td>
                    <td className="px-5 py-3.5 text-[#6B7488]">{g.birdTypes.join(', ')}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-[#3A4256]">{g.batchesCount}</td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{g.totalBirds.toLocaleString('pt-MZ')}</td>
                    <td className="px-5 py-3.5 text-right">
                      <span className={`font-semibold ${g.mortalityRate > 5 ? 'text-red-600' : 'text-emerald-700'}`}>
                        {g.mortalityRate}% ({g.mortalityTotal})
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">
                      {g.avgWeightG != null ? `${g.avgWeightG.toLocaleString('pt-MZ')} g` : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{g.totalEggs.toLocaleString('pt-MZ')}</td>
                    <td className="px-5 py-3.5 text-right text-[#3A4256]">{g.totalFeedKg.toLocaleString('pt-MZ')}</td>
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
