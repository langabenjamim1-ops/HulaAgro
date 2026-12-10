'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ChartCard } from '@/components/dashboard/dash-ui'
import {
  BROILERS_ENDPOINT, BroilerBatchTable, BroilerGrowthChart, BroilerInsights, BroilerKpis, BroilerPriceBar, useBroilersAnalysis,
} from '@/components/production/broilers-kit'

type Props = {
  from: string
  to: string
  batch: string | null
  /** Chamado depois de gravar o preço do kg, para a valorização do painel ler o valor novo. */
  onPricesSaved?: () => void
}

/** Análise dos frangos de corte no painel: a mesma leitura da página Produção → Frangos de corte. */
export default function BroilersAnalysisPanel({ from, to, batch, onPricesSaved }: Props) {
  const url = useMemo(() => {
    const query = new URLSearchParams({ from, to })
    if (batch) query.set('batch', batch)
    return `${BROILERS_ENDPOINT}?${query.toString()}`
  }, [from, to, batch])
  const { data, loading, error, reload } = useBroilersAnalysis(url)

  if (error) return <p role="alert" className="rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] px-5 py-4 text-sm text-[#7A4A0A]">{error}</p>

  return <div className="space-y-4">
    {data?.prices_table_missing && <p role="alert" className="rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] px-5 py-3 text-sm text-[#7A4A0A]">Falta criar a tabela de preços. Execute o ficheiro 05_farm_prices.sql no Supabase para guardar o preço do kg.</p>}
    {data && <BroilerInsights insights={data.insights} limit={4} />}
    <BroilerKpis data={data} loading={loading} />
    {data && <BroilerPriceBar price={data.price_kg} onSaved={() => { reload(); onPricesSaved?.() }} />}
    <div className="grid gap-4 xl:grid-cols-5">
      <ChartCard className="xl:col-span-2"><BroilerGrowthChart data={data} /></ChartCard>
      <div className="xl:col-span-3">{data ? <BroilerBatchTable rows={data.batches} compact /> : <p className="rounded-xl bg-white px-5 py-8 text-center text-sm text-[#737B72] shadow-card">A carregar…</p>}</div>
    </div>
    <div className="flex justify-end">
      <Link href="/modules/production/broilers" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-ink hover:underline">Registar e gerir a produção de corte<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </div>
  </div>
}