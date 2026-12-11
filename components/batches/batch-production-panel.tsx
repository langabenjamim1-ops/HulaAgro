'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { birdTypeLabel, formatNumber } from '@/lib/batches/labels'

type Batch = { id: string; batch_code: string; bird_type: string; birds_count: number; alive_count: number; mortality_total: number; status: string }
type ProductionRow = {
  id: string; record_date: string; record_kind: string | null
  eggs_produced: number | null; eggs_broken: number | null; feed_consumption: number | null; water_consumption: number | null
  average_weight: number | null; sample_size: number | null; mortality_count: number | null; notes: string | null
}

const dateText = (value: string) => { const d = new Date(`${String(value).slice(0, 10)}T00:00:00`); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('pt-MZ') }
const num = (value: number | null | undefined, unit = '') => (value === null || value === undefined ? '—' : `${Number(value).toLocaleString('pt-MZ', { maximumFractionDigits: 2 })}${unit}`)

async function readJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<Record<string, unknown>>
}

export function BatchProductionPanel({ batchId }: { batchId: string }) {
  const [batch, setBatch] = useState<Batch | null>(null)
  const [rows, setRows] = useState<ProductionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [batchResponse, rowsResponse] = await Promise.all([
        fetch(`/api/batches/${batchId}`, { cache: 'no-store' }),
        fetch(`/api/production?batch_id=${batchId}&limit=100`, { cache: 'no-store' }),
      ])
      const batchData = await readJson(batchResponse)
      if (!batchResponse.ok) throw new Error(String(batchData.error || 'Não foi possível carregar o lote.'))
      const rowsData: unknown = await rowsResponse.json().catch(() => ({}))
      if (!rowsResponse.ok) throw new Error(String((rowsData as { error?: string }).error || 'Não foi possível carregar os registos.'))
      setBatch(batchData as unknown as Batch)
      setRows(Array.isArray(rowsData) ? (rowsData as ProductionRow[]) : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao carregar os dados do lote.')
    } finally {
      setLoading(false)
    }
  }, [batchId])

  useEffect(() => { void load() }, [load])

  if (loading) return <p className="p-8 text-center text-sm text-[#737B72]">A carregar…</p>
  if (!batch) return <div role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">{error || 'Lote não encontrado.'}</div>

  const layer = batch.bird_type === 'layers' || batch.bird_type === 'breeders'
  const active = batch.status === 'active'
  const dailyRows = rows.filter((row) => row.record_kind === 'daily')
  const weighingRows = rows.filter((row) => row.record_kind === 'weighing')

  return <div className="space-y-6 pb-8">
    <section className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Lote</p><p className="mt-2 text-xl font-bold text-[#292F29]">{batch.batch_code}</p><p className="text-xs text-[#737B72]">{birdTypeLabel(batch.bird_type)}</p></div>
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Aves vivas</p><p className="mt-2 text-xl font-bold text-[#292F29]">{formatNumber(batch.alive_count)} <span className="text-sm font-normal text-[#737B72]">/ {formatNumber(batch.birds_count)}</span></p></div>
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-5"><p className="text-sm text-[#737B72]">Mortes registadas</p><p className="mt-2 text-xl font-bold text-[#292F29]">{formatNumber(batch.mortality_total)}</p><p className="text-xs text-[#737B72]">Registadas no módulo Produção.</p></div>
    </section>

    {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    {active
      ? <section className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] p-5 sm:flex-row sm:items-center">
        <p className="text-sm text-[#34472D]">Aqui só consulta o histórico. Para lançar o registo do dia ou uma pesagem, use o módulo Produção.</p>
        <Link href={`/modules/production/${layer ? 'layers' : 'broilers'}?novo=${batchId}`} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#34472D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover">Registar em Produção<ArrowRight className="h-4 w-4" /></Link>
      </section>
      : <p className="rounded-lg bg-[#F8F9F6] p-3 text-sm text-[#737B72]">Este lote já não está ativo: só pode consultar os registos.</p>}

    <section className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-sm">
      <div className="border-b border-[#E5E8E2] px-5 py-4"><h2 className="font-bold text-[#292F29]">Registos diários</h2></div>
      {dailyRows.length === 0 ? <p className="p-6 text-center text-sm text-[#737B72]">Ainda não há registos diários neste lote.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-[#F8F9F6] text-left text-xs uppercase text-[#737B72]"><tr><th className="px-4 py-3">Data</th>{layer && <th className="px-4 py-3">Ovos</th>}{layer && <th className="px-4 py-3">Partidos</th>}<th className="px-4 py-3">Ração</th><th className="px-4 py-3">Água</th><th className="px-4 py-3">Mortes</th><th className="px-4 py-3">Observações</th></tr></thead><tbody>{dailyRows.map((row) => <tr key={row.id} className="border-t border-[#E5E8E2]"><td className="px-4 py-3">{dateText(row.record_date)}</td>{layer && <td className="px-4 py-3">{num(row.eggs_produced)}</td>}{layer && <td className="px-4 py-3">{num(row.eggs_broken)}</td>}<td className="px-4 py-3">{num(row.feed_consumption, ' kg')}</td><td className="px-4 py-3">{num(row.water_consumption, ' L')}</td><td className="px-4 py-3">{num(row.mortality_count)}</td><td className="max-w-xs px-4 py-3 text-[#737B72]">{row.notes || '—'}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-sm">
      <div className="border-b border-[#E5E8E2] px-5 py-4"><h2 className="font-bold text-[#292F29]">Pesagens</h2></div>
      {weighingRows.length === 0 ? <p className="p-6 text-center text-sm text-[#737B72]">Ainda não há pesagens neste lote.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-[#F8F9F6] text-left text-xs uppercase text-[#737B72]"><tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Peso médio</th><th className="px-4 py-3">Aves pesadas</th><th className="px-4 py-3">Observações</th></tr></thead><tbody>{weighingRows.map((row) => <tr key={row.id} className="border-t border-[#E5E8E2]"><td className="px-4 py-3">{dateText(row.record_date)}</td><td className="px-4 py-3">{num(row.average_weight, ' g')}</td><td className="px-4 py-3">{num(row.sample_size)}</td><td className="max-w-xs px-4 py-3 text-[#737B72]">{row.notes || '—'}</td></tr>)}</tbody></table></div>}
    </section>
  </div>
}