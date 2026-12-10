'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Bird, Egg, Percent, PackageCheck, TrendingUp, Wallet, Wheat } from 'lucide-react'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'
import { ChartCard, KpiTile } from '@/components/dashboard/dash-ui'
import { money, number, shortDate } from '@/components/production/broilers-kit'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import type { LayersAnalysis } from '@/lib/batches/layers-economics'

export type LayersData = LayersAnalysis & {
  batch: string | null
  batch_options: { id: string; code: string; status: string }[]
  migration_missing: boolean
  prices_table_missing: boolean
}
export type LayerBatchRow = LayersData['batches'][number]

export const LAYERS_ENDPOINT = '/api/dashboard/layers-analysis'

const dash = '—'
const pct = (value: number | null, digits = 1) => (value === null || value === undefined ? dash : `${number(value, digits)}%`)

/** Carrega a análise de postura e permite recarregá-la (limpa a memória curta do browser antes). */
export function useLayersAnalysis(url: string) {
  const [data, setData] = useState<LayersData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getClientJson<LayersData>(url, tick === 0 ? undefined : 0)
      .then((result) => { if (!cancelled) { setData(result); setError(null) } })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Falha ao carregar a análise de postura.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [url, tick])

  const reload = useCallback(() => {
    invalidateClientData(LAYERS_ENDPOINT)
    invalidateClientData('/api/dashboard/valuation')
    invalidateClientData('/api/dashboard/summary')
    setTick((value) => value + 1)
  }, [])

  return { data, loading, error, reload }
}

/** Médias ponderadas pelas aves vivas dos lotes ativos: o bando inteiro como se fosse um só. */
export function flockSummary(rows: LayerBatchRow[]) {
  const active = rows.filter((row) => row.status === 'active')
  const alive = active.reduce((sum, row) => sum + row.alive, 0)
  const initial = active.reduce((sum, row) => sum + row.initial, 0)
  const dead = active.reduce((sum, row) => sum + row.dead_total, 0)
  const withRate = active.filter((row) => row.rate_7d !== null && row.alive > 0)
  const rateWeight = withRate.reduce((sum, row) => sum + row.alive, 0)
  const rate7 = rateWeight > 0 ? withRate.reduce((sum, row) => sum + (row.rate_7d as number) * row.alive, 0) / rateWeight : null
  const withTarget = withRate.filter((row) => row.target_rate !== null)
  const targetWeight = withTarget.reduce((sum, row) => sum + row.alive, 0)
  const target = targetWeight > 0 ? withTarget.reduce((sum, row) => sum + (row.target_rate as number) * row.alive, 0) / targetWeight : null
  const targetRate7 = targetWeight > 0 ? withTarget.reduce((sum, row) => sum + (row.rate_7d as number) * row.alive, 0) / targetWeight : null
  return { activeCount: active.length, alive, initial, mortalityPct: initial > 0 ? (dead / initial) * 100 : null, rate7, target, targetRate7 }
}

// ───────────────────────── Indicadores ─────────────────────────
export function LayerKpis({ data, loading }: { data: LayersData | null; loading: boolean }) {
  const t = data?.totals
  const flock = useMemo(() => flockSummary(data?.batches ?? []), [data])
  const v = (value: string) => (loading || !data ? dash : value)
  const recordDays = data ? data.series.eggs.filter((eggs) => eggs > 0).length : 0
  const forecast = data?.forecast
  const gap = flock.target !== null && flock.targetRate7 !== null ? flock.targetRate7 - flock.target : null
  const result = t?.result ?? null

  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <KpiTile label="Aves vivas (lotes ativos)" value={v(flock.activeCount > 0 ? number(flock.alive) : dash)} icon={<Bird />} iconClass="bg-brand-tint text-brand-ink" loading={loading}>
      <p className="text-xs text-[#737B72]">{data ? `${number(flock.activeCount)} lote(s) ativo(s) · ${number(flock.initial)} aves à entrada` : ''}</p>
    </KpiTile>
    <KpiTile label="Ovos no período" value={v(t ? number(t.eggs) : dash)} icon={<Egg />} iconClass="bg-[#E1F7F0] text-[#34845A]" loading={loading}>
      <p className="text-xs text-[#737B72]">{t && t.eggs > 0 ? `${number(t.eggs / Math.max(1, recordDays))} ovos por dia com registo · ${number(t.favos)} favos de ${data?.prices.eggs_per_tray}` : 'Registe a postura diária para ver a produção'}</p>
    </KpiTile>
    <KpiTile label="Taxa de postura" value={v(t?.rate !== null && t?.rate !== undefined ? pct(t.rate) : dash)} icon={<Percent />} iconClass="bg-[#EAF0F5] text-[#5283A8]" loading={loading}>
      <p className="text-xs text-[#737B72]">
        {flock.rate7 !== null ? `Últimos 7 dias: ${pct(flock.rate7)}` : 'Ovos ÷ aves vivas, nos dias com registo'}
        {gap !== null && flock.target !== null ? ` · padrão ${pct(flock.target)} (${gap >= 0 ? '+' : '−'}${number(Math.abs(gap), 1)} pts)` : ''}
      </p>
    </KpiTile>
    <KpiTile label="Ovos partidos" value={v(t?.broken_pct !== null && t?.broken_pct !== undefined ? pct(t.broken_pct) : dash)} icon={<PackageCheck />} iconClass="bg-[#FDF6EB] text-[#9A5B13]" tone={t?.broken_pct !== null && t?.broken_pct !== undefined && t.broken_pct > 5 ? 'pink' : 'default'} loading={loading}>
      <p className="text-xs text-[#737B72]">{t ? `${number(t.broken)} ovos partidos${t.losses.eggs > 0 ? ` · ${money(t.losses.eggs)} perdidos` : ''}` : ''}</p>
    </KpiTile>
    <KpiTile label="Mortalidade acumulada" value={v(flock.mortalityPct !== null ? pct(flock.mortalityPct, 2) : dash)} icon={<Percent />} iconClass="bg-[#FBF2F1] text-[#C65353]" loading={loading}>
      <p className="text-xs text-[#737B72]">{t ? `${number(t.losses.birds_dead)} aves mortas e ${number(t.losses.birds_culled)} descartadas no período` : ''}</p>
    </KpiTile>
    <KpiTile label="Ração por ave" value={v(t?.feed.g_per_bird_day ? `${number(t.feed.g_per_bird_day)} g/dia` : dash)} icon={<Wheat />} iconClass="bg-[#FDF6EB] text-[#9A5B13]" loading={loading}>
      <p className="text-xs text-[#737B72]">{t?.feed.kg ? `${number(t.feed.kg, 1)} kg no período${t.feed.kg_per_dozen !== null ? ` · ${number(t.feed.kg_per_dozen, 2)} kg por dúzia` : ''}` : 'Precisa de ração registada'}</p>
    </KpiTile>
    <KpiTile label="Previsão · próximos 7 dias" value={v(forecast?.ok ? `${number(forecast.next7_eggs)} ovos` : dash)} icon={<TrendingUp />} iconClass="bg-[#EAF0F5] text-[#5283A8]" loading={loading}>
      <p className="text-xs text-[#737B72]">{forecast?.ok ? (forecast.trend_pct !== null ? `${forecast.trend_pct > 0 ? '+' : ''}${number(forecast.trend_pct, 1)}% face aos últimos 7 dias registados` : `${number(forecast.last7_eggs)} ovos nos últimos 7 dias registados`) : forecast?.reason ?? ''}</p>
    </KpiTile>
    <KpiTile label={result !== null && result < 0 ? 'Prejuízo estimado' : 'Lucro estimado'} value={v(result !== null ? money(result) : dash)} icon={<Wallet />} iconClass="bg-[#EDF2E8] text-[#7A8DA0]" tone={result !== null && result < 0 ? 'pink' : 'default'} loading={loading}>
      <p className="text-xs text-[#737B72]">{result !== null ? `Valor dos ovos − custos${t?.margin_pct !== null && t?.margin_pct !== undefined ? ` · margem ${pct(t.margin_pct)}` : ''}` : 'Precisa do preço do ovo (em Preços e favo)'}</p>
    </KpiTile>
  </div>
}

// ───────────────────────── Curva de postura ─────────────────────────
const LINE_COLORS = ['#34472D', '#637C45', '#A88952', '#4E6439', '#C65353', '#737B72']

export function LayerCurveChart({ data, includeFinished }: { data: LayersData | null; includeFinished: boolean }) {
  const { rows, series } = useMemo(() => {
    const curves = (data?.curves ?? []).filter((curve) => includeFinished || curve.status === 'active' || data?.batch === curve.id)
    const weeks = new Set<number>()
    for (const curve of curves) for (const point of curve.points) weeks.add(point.week)
    const list = [...weeks].sort((a, b) => a - b).map((week) => {
      const row: Record<string, number | null> = { week }
      for (const curve of curves) {
        const point = curve.points.find((item) => item.week === week)
        row[`r_${curve.id}`] = point?.rate ?? null
        row[`s_${curve.id}`] = point?.std ?? null
      }
      return row
    })
    return { rows: list, series: curves.map((curve) => ({ id: curve.id, code: curve.code, hasStd: curve.points.some((point) => point.std !== null) })) }
  }, [data, includeFinished])

  const anyStd = series.some((item) => item.hasStd)
  return <div>
    <h3 className="font-heading text-base font-semibold text-[#292F29]">Curva de postura</h3>
    <p className="mt-1 text-xs text-[#737B72]">Taxa de postura (%) por semana de idade do lote, contra o padrão da linhagem{anyStd ? '' : ' (preencha as curvas em Configuração → Padrões das linhagens para o ver)'}.</p>
    <div className="mt-4 h-[300px]">
      {!series.length ? <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#E5E8E2] bg-[#F8F9F6] px-4 text-center text-sm text-[#737B72]">Ainda não há postura registada em lotes com data de nascimento.</div>
        : <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="week" type="number" domain={['dataMin', 'dataMax']} allowDecimals={false} tick={{ fill: CHART_COLORS.tick, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART_COLORS.grid }} label={{ value: 'Idade (semanas)', position: 'insideBottom', offset: -2, fill: CHART_COLORS.tick, fontSize: 11 }} height={36} />
            <YAxis domain={[0, 100]} tick={{ fill: CHART_COLORS.tick, fontSize: 11 }} tickLine={false} axisLine={false} width={44} tickFormatter={(value) => `${value}%`} />
            <Tooltip formatter={(value, name) => [`${number(Number(value), 1)}%`, String(name)]} labelFormatter={(label) => `Semana ${label}`} contentStyle={{ borderRadius: 8, border: '1px solid #E5E8E2', fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {series.map((item, index) => item.hasStd ? <Line key={`s_${item.id}`} type="monotone" dataKey={`s_${item.id}`} name={`Padrão · ${item.code}`} stroke={LINE_COLORS[index % LINE_COLORS.length]} strokeOpacity={0.45} strokeDasharray="6 4" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} /> : null)}
            {series.map((item, index) => <Line key={`r_${item.id}`} type="monotone" dataKey={`r_${item.id}`} name={`Lote ${item.code}`} stroke={LINE_COLORS[index % LINE_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>}
    </div>
  </div>
}

export function LayerCurveCard({ data, includeFinished }: { data: LayersData | null; includeFinished: boolean }) {
  return <ChartCard><LayerCurveChart data={data} includeFinished={includeFinished} /></ChartCard>
}

// ───────────────────────── Tabela de lotes ─────────────────────────
type Level = 'ok' | 'warn' | 'bad' | 'nodata' | 'finished'
const LEVEL_CHIP: Record<Level, string> = {
  ok: 'bg-[#EDF2E8] text-[#34472D]', warn: 'bg-amber-50 text-amber-800', bad: 'bg-[#FBF2F1] text-[#C65353]',
  nodata: 'bg-[#F1F3EE] text-[#737B72]', finished: 'border border-[#E5E8E2] bg-[#F8F9F6] text-[#292F29]',
}

export function layerLevel(row: LayerBatchRow): { level: Level; label: string } {
  if (row.status !== 'active') return { level: 'finished', label: 'Terminado' }
  if (row.history_days === 0 && row.eggs === 0) return { level: 'nodata', label: 'Sem registos' }
  if (row.result !== null && row.result < 0) return { level: 'bad', label: 'Prejuízo' }
  if (row.break_even_rate !== null && row.rate_7d !== null && row.rate_7d < row.break_even_rate) return { level: 'bad', label: 'Abaixo do equilíbrio' }
  if (row.rate_7d !== null && row.target_rate !== null && row.target_rate - row.rate_7d >= 5) return { level: 'warn', label: 'Abaixo do padrão' }
  if (row.stale_days !== null && row.stale_days > 3) return { level: 'warn', label: 'Sem registo recente' }
  if (row.result === null) return { level: 'nodata', label: 'Sem preço' }
  return { level: 'ok', label: 'Em ordem' }
}

function whenText(when: LayerBatchRow['when']): { text: string; cls: string } {
  if (!when) return { text: dash, cls: 'text-[#737B72]' }
  if (when.status === 'abaixo_ja') return { text: 'Já está abaixo', cls: 'font-semibold text-[#C65353]' }
  if (when.status === 'previsto') return { text: `${shortDate(when.date)} (${when.days} d)`, cls: `font-semibold ${when.days <= 90 ? 'text-amber-700' : 'text-[#292F29]'}` }
  if (when.status === 'nao_previsto') return { text: 'Sem queda prevista', cls: 'text-[#34472D]' }
  return { text: 'Falta curva', cls: 'text-[#737B72]' }
}

export function LayerBatchTable({ rows, selected, onSelect, actions }: {
  rows: LayerBatchRow[]; selected?: string | null; onSelect?: (id: string | null) => void; actions?: (row: LayerBatchRow) => ReactNode
}) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-5 py-8 text-center text-sm text-[#737B72]">Não há lotes de poedeiras neste período. <Link href="/modules/batches/create" className="font-semibold text-primary underline">Criar lote</Link></p>
  const th = 'whitespace-nowrap px-3 py-2.5 text-left'
  const td = 'whitespace-nowrap px-3 py-2.5 tabular-nums'
  return <div className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white">
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60 text-[11px] font-semibold uppercase tracking-wider text-[#737B72]">
          <tr><th className={th}>Lote</th><th className={th}>Estado</th><th className={th}>Idade</th><th className={th}>Aves vivas</th><th className={th}>Mortalidade</th><th className={th}>Postura 7 dias</th><th className={th}>Ovos</th><th className={th}>Partidos</th><th className={th}>Ração</th><th className={th}>Último registo</th><th className={th}>Deixa de compensar</th>{actions && <th className={th}><span className="sr-only">Ações</span></th>}</tr>
        </thead>
        <tbody className="divide-y divide-[#E5E8E2]">
          {rows.map((row) => {
            const isSelected = selected === row.id
            const state = layerLevel(row)
            const rate = row.rate_7d ?? row.rate
            const gap = row.rate_7d !== null && row.target_rate !== null ? row.rate_7d - row.target_rate : null
            const w = whenText(row.when)
            const stale = row.status === 'active' && row.stale_days !== null && row.stale_days > 1
            return <tr key={row.id} className={`transition-colors ${isSelected ? 'bg-[#EDF2E8]/60' : 'hover:bg-[#F8F9F6]'}`}>
              <td className={`${td} font-semibold text-[#292F29]`}>
                {onSelect ? <button type="button" aria-pressed={isSelected} onClick={() => onSelect(isSelected ? null : row.id)} className="text-left text-primary hover:underline" title="Filtrar a página por este lote">{row.code}</button> : <Link href={`/modules/batches/${row.id}/registos`} className="text-primary hover:underline">{row.code}</Link>}
                {row.genetics && <span className="block text-xs font-normal text-[#737B72]">{row.genetics}</span>}
              </td>
              <td className={td}><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${LEVEL_CHIP[state.level]}`}>{state.label}</span></td>
              <td className={td}>{row.age_days !== null ? `${number(row.age_days / 7, 1)} sem.` : dash}{row.age_days !== null && <span className="block text-xs text-[#737B72]">{row.age_days} dias</span>}</td>
              <td className={td}>{number(row.alive)}<span className="block text-xs text-[#737B72]">de {number(row.initial)}</span></td>
              <td className={td}>{row.mortality_pct !== null ? `${number(row.mortality_pct, 2)}%` : dash}<span className="block text-xs text-[#737B72]">{number(row.dead_total)} mortas</span></td>
              <td className={td}>{pct(rate)}
                {gap !== null ? <span className={`block text-xs font-semibold ${gap >= -2 ? 'text-[#34472D]' : 'text-[#C65353]'}`}>{gap >= 0 ? '+' : '−'}{number(Math.abs(gap), 1)} pts vs padrão</span>
                  : row.break_even_rate !== null ? <span className="block text-xs text-[#737B72]">mínimo {pct(row.break_even_rate)}</span> : null}</td>
              <td className={td}>{number(row.eggs)}<span className="block text-xs text-[#737B72]">{number(row.good)} vendáveis</span></td>
              <td className={td}>{pct(row.broken_pct)}<span className="block text-xs text-[#737B72]">{number(row.broken)} ovos</span></td>
              <td className={td}>{row.feed_kg > 0 ? `${number(row.feed_kg, 1)} kg` : dash}{row.feed_g_bird_day !== null && <span className="block text-xs text-[#737B72]">{row.feed_g_bird_day} g/ave/dia</span>}</td>
              <td className={td}>{row.last_record ? shortDate(row.last_record) : dash}{stale && <span className="block text-xs font-semibold text-amber-700">há {row.stale_days} dias</span>}</td>
              <td className={`${td} ${w.cls}`}>{row.status === 'active' ? w.text : dash}</td>
              {actions && <td className={`${td} text-right`}>{actions(row)}</td>}
            </tr>
          })}
        </tbody>
      </table>
    </div>
  </div>
}
