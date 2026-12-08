'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Egg, Percent, RefreshCw, Scale, TrendingUp } from 'lucide-react'
import { TimelineChart } from '@/components/charts/timeline-chart'
import { ChartCard, KpiTile } from '@/components/dashboard/dash-ui'
import { number } from '@/components/production/broilers-kit'
import { LayerCurveCard, LAYERS_ENDPOINT, flockSummary, useLayersAnalysis } from '@/components/production/layers-kit'

const PRESETS = [{ days: 7, label: '7 dias' }, { days: 30, label: '30 dias' }, { days: 90, label: '90 dias' }, { days: 365, label: '1 ano' }]
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const percent = (value: number | null | undefined) => value === null || value === undefined ? '—' : `${number(value, 1)}%`

export default function LayingRatePage() {
  const [period, setPeriod] = useState(30)
  const [batch, setBatch] = useState('')
  const to = today()
  const from = addDays(to, -(period - 1))
  const endpoint = useMemo(() => `${LAYERS_ENDPOINT}?from=${from}&to=${to}${batch ? `&batch=${encodeURIComponent(batch)}` : ''}`, [from, to, batch])
  const { data, loading, error, reload } = useLayersAnalysis(endpoint)
  const flock = useMemo(() => flockSummary(data?.batches ?? []), [data])
  const series = data?.series.dates.map((date, index) => ({ date, value: data.series.rate[index] ?? null })) ?? []
  const recentFrom = addDays(to, -6)
  const recentRows = data?.series.dates.map((date, index) => ({ date, eggs: data.series.eggs[index], alive: data.series.alive[index] })).filter((row) => row.date >= recentFrom && row.alive > 0) ?? []
  const recentEggs = recentRows.reduce((sum, row) => sum + row.eggs, 0)
  const recentAlive = recentRows.reduce((sum, row) => sum + row.alive, 0)
  const recentRate = recentAlive > 0 ? (recentEggs / recentAlive) * 100 : null
  const latest = [...series].reverse().find((point) => point.value !== null)?.value ?? null
  const gap = recentRate !== null && flock.target !== null ? recentRate - flock.target : null

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-4 rounded-[20px] bg-white p-5 shadow-card sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink">Produção · poedeiras</p>
        <h1 className="mt-1 text-2xl font-bold text-[#272D3B]">Taxa de postura</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B7488]">Acompanhe ovos por ave viva, compare com o padrão da linhagem e identifique que lotes precisam de atenção.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/modules/production/layers" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover">
          <Egg className="h-4 w-4" aria-hidden="true" />Registar postura
        </Link>
        <Link href="/modules/configuration/genetics-standards" className="inline-flex items-center gap-2 rounded-lg border border-[#D5DDEE] bg-white px-4 py-2.5 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">
          <Scale className="h-4 w-4" aria-hidden="true" />Padrões das linhagens
        </Link>
      </div>
    </header>

    <section className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4" aria-label="Filtros da análise">
      <label className="space-y-1 text-sm font-medium text-[#3A4256]">Período
        <select value={period} onChange={(event) => setPeriod(Number(event.target.value))} className="block h-10 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm">
          {PRESETS.map((preset) => <option key={preset.days} value={preset.days}>{preset.label}</option>)}
        </select>
      </label>
      <label className="min-w-52 space-y-1 text-sm font-medium text-[#3A4256]">Lote
        <select value={batch} onChange={(event) => setBatch(event.target.value)} className="block h-10 w-full rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm">
          <option value="">Todos os lotes de postura</option>
          {(data?.batch_options ?? []).map((row) => <option key={row.id} value={row.id}>{row.code}{row.status === 'active' ? '' : ' · terminado'}</option>)}
        </select>
      </label>
      <button type="button" onClick={reload} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm font-medium text-[#3A4256] hover:bg-[#F4F7FE] disabled:opacity-60">
        <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />Atualizar
      </button>
      <p className="ml-auto self-center text-xs text-[#6B7488]">{from} a {to}</p>
    </section>

    {error && <div role="alert" className="rounded-xl border border-[#F3C9CC] bg-[#FFF7F7] p-4 text-sm text-[#C0383F]">{error}</div>}
    {loading && !data && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">{[0, 1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse rounded-xl bg-[#F4F7FE]" />)}</div>}
    {data && data.batch_options.length === 0 && <div className="rounded-xl border border-dashed border-[#D5DDEE] bg-white px-5 py-8 text-center">
      <p className="font-semibold text-[#3A4256]">Ainda não há lotes de postura</p>
      <p className="mt-1 text-sm text-[#6B7488]">Crie um lote de poedeiras ou reprodução para começar a acompanhar a taxa.</p>
      <Link href="/modules/batches/create" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-ink underline">Criar lote <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </div>}

    {data && data.batch_options.length > 0 && <>
      <div className={loading ? 'grid gap-4 opacity-60 sm:grid-cols-2 xl:grid-cols-4' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4'}>
        <KpiTile label="Taxa no período" value={percent(data.totals.rate)} icon={<Percent />} iconClass="bg-[#E8F0FB] text-[#3B6FB8]">
          <p className="text-xs text-[#9AA4BA]">Ovos ÷ aves-dia, ponderado pelos dias com registo</p>
        </KpiTile>
        <KpiTile label="Postura recente · 7 dias" value={percent(recentRate)} icon={<TrendingUp />} iconClass="bg-[#E1F7F0] text-[#1E9E7E]">
          <p className="text-xs text-[#9AA4BA]">Ovos ÷ aves-dia, nos dias com registo</p>
        </KpiTile>
        <KpiTile label="Padrão da linhagem" value={percent(flock.target)} icon={<Scale />} iconClass="bg-[#F0E9FB] text-[#7A55B8]">
          <p className="text-xs text-[#9AA4BA]">{gap === null ? 'Requer registos recentes e curva genética configurada' : `${gap >= 0 ? '+' : '−'}${number(Math.abs(gap), 1)} pontos face à postura recente`}</p>
        </KpiTile>
        <KpiTile label="Última taxa diária" value={percent(latest)} icon={<Egg />} iconClass="bg-[#FDF1E3] text-[#B85F0A]">
          <p className="text-xs text-[#9AA4BA]">{data.totals.eggs.toLocaleString('pt-MZ')} ovos no período · {number(flock.alive)} aves vivas em lotes ativos</p>
        </KpiTile>
      </div>

      <ChartCard>
        <TimelineChart title="Evolução diária da postura" subtitle="Taxa calculada por dia: ovos recolhidos ÷ aves vivas no início desse dia." data={series} unit="%" valueLabel="Taxa de postura" decimals={1} showTotal={false} empty="Ainda não há registos de postura neste período." color="#2D62ED" />
      </ChartCard>

      <section className="overflow-hidden rounded-[20px] bg-white shadow-card" aria-label="Taxa por lote">
        <div className="border-b border-[#EDF1FB] px-5 py-4">
          <h2 className="font-bold text-[#272D3B]">Desempenho por lote</h2>
          <p className="mt-1 text-xs text-[#6B7488]">Taxa recente compara os últimos sete dias de calendário com registos com o padrão da linhagem.</p>
        </div>
        {data.batches.length === 0 ? <p className="px-5 py-8 text-center text-sm text-[#6B7488]">Não há dados de postura para este lote e período.</p> : <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr><th className="px-4 py-3">Lote</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Taxa recente</th><th className="px-4 py-3">Padrão</th><th className="px-4 py-3">Diferença</th><th className="px-4 py-3">Último registo</th></tr></thead>
            <tbody>{data.batches.map((row) => {
              const difference = row.rate_7d !== null && row.target_rate !== null ? row.rate_7d - row.target_rate : null
              return <tr key={row.id} className="border-t border-[#EDF1FB]">
                <td className="px-4 py-3 font-semibold text-[#272D3B]">{row.code}</td>
                <td className="px-4 py-3 text-[#6B7488]">{row.status === 'active' ? 'Ativo' : 'Terminado'}</td>
                <td className="px-4 py-3 tabular-nums">{percent(row.rate_7d)}</td>
                <td className="px-4 py-3 tabular-nums">{percent(row.target_rate)}</td>
                <td className={`px-4 py-3 tabular-nums ${difference === null ? 'text-[#9AA4BA]' : difference >= 0 ? 'text-[#1E7F66]' : 'text-[#C0383F]'}`}>{difference === null ? '—' : `${difference >= 0 ? '+' : '−'}${number(Math.abs(difference), 1)} pts`}</td>
                <td className="px-4 py-3 text-[#6B7488]">{row.last_record ?? '—'}</td>
              </tr>
            })}</tbody>
          </table>
        </div>}
      </section>

      <LayerCurveCard data={data} includeFinished />
      <p className="text-xs leading-5 text-[#6B7488]">A taxa do período é ponderada por aves-dia e inclui apenas datas com produção registada. A curva genética depende dos padrões configurados por idade. <Link href="/modules/production/layers" className="font-semibold text-brand-ink underline">Gerir registos de postura</Link>.</p>
    </>}
  </div>
}
