'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Bird, CalendarClock, CheckCircle2, Gauge, Info, Lightbulb, Pencil, Percent, Scale, Tag, Wallet, Wheat, XCircle } from 'lucide-react'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'
import { ChartCard, KpiTile } from '@/components/dashboard/dash-ui'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import type { BroilerBatchRow, BroilersAnalysis, Insight, Tone } from '@/lib/batches/broilers-analysis'

export type BroilersData = BroilersAnalysis & {
  batch_options: { id: string; code: string; status: string }[]
  prices_table_missing: boolean
}

export const BROILERS_ENDPOINT = '/api/dashboard/broilers-analysis'

export const number = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const money = (value: number) => `MZN ${number(value, 2)}`
export const shortDate = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
export const longDate = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' })
const dash = '—'

/** Carrega a análise e permite recarregá-la (limpa a memória curta do browser antes). */
export function useBroilersAnalysis(url: string) {
  const [data, setData] = useState<BroilersData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getClientJson<BroilersData>(url, tick === 0 ? undefined : 0)
      .then((result) => { if (!cancelled) { setData(result); setError(null) } })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Falha ao carregar a análise de frangos de corte.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [url, tick])

  const reload = useCallback(() => {
    invalidateClientData(BROILERS_ENDPOINT)
    invalidateClientData('/api/dashboard/valuation')
    invalidateClientData('/api/dashboard/summary')
    setTick((value) => value + 1)
  }, [])

  return { data, loading, error, reload }
}

// ───────────────────────── Alertas ─────────────────────────
const TONE_STYLE: Record<Tone, { box: string; icon: string; Icon: typeof Info }> = {
  good: { box: 'border-[#D5EFE6] bg-[#F3FBF8]', icon: 'text-[#1E9E7E]', Icon: CheckCircle2 },
  warn: { box: 'border-[#F2DDBF] bg-[#FFFAF2]', icon: 'text-[#B85F0A]', Icon: AlertTriangle },
  bad: { box: 'border-[#F3C9CC] bg-[#FFF7F7]', icon: 'text-[#C0383F]', Icon: XCircle },
  info: { box: 'border-[#E2E8F5] bg-[#F7F9FD]', icon: 'text-[#3B6FB8]', Icon: Lightbulb },
}

export function BroilerInsights({ insights, limit = 6 }: { insights: Insight[]; limit?: number }) {
  if (!insights.length) return null
  const shown = insights.slice(0, limit)
  return <div className="space-y-2" aria-label="Leitura dos lotes">
    {shown.map((item, index) => {
      const style = TONE_STYLE[item.tone]
      return <div key={`${item.title}-${index}`} className={`flex items-start gap-3 rounded-xl border p-3.5 ${style.box}`}>
        <style.Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.icon}`} aria-hidden="true" />
        <div className="min-w-0"><p className="text-sm font-semibold text-[#272D3B]">{item.title}</p><p className="mt-0.5 text-xs leading-5 text-[#6B7488]">{item.text}</p></div>
      </div>
    })}
    {insights.length > limit && <p className="px-1 text-xs text-[#6B7488]">e mais {insights.length - limit} por ver.</p>}
  </div>
}

// ───────────────────────── Indicadores ─────────────────────────
export function BroilerKpis({ data, loading }: { data: BroilersData | null; loading: boolean }) {
  const t = data?.totals
  const price = data?.price_kg ?? null
  const result = t?.result ?? null
  const next = t?.next_slaughter ?? null
  const hasLive = (t?.active_batches ?? 0) > 0 || !!data?.batch
  const v = (value: string) => (loading || !data ? dash : value)
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <KpiTile label={data?.batch ? 'Aves vivas no lote' : 'Aves vivas (lotes ativos)'} value={v(hasLive && t ? number(t.alive) : dash)} icon={<Bird />} iconClass="bg-brand-tint text-brand-ink" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t ? `${number(t.active_batches)} lote(s) ativo(s) · ${number(t.initial)} aves à entrada` : ''}</p>
    </KpiTile>
    <KpiTile label="Peso médio atual" value={v(t?.avg_weight_g ? `${number(t.avg_weight_g)} g` : dash)} icon={<Scale />} iconClass="bg-[#E1F7F0] text-[#1E9E7E]" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t?.avg_weight_g ? `Última pesagem de cada lote${t.avg_age_days !== null ? ` · idade média ${t.avg_age_days} dias` : ''}` : 'Registe uma pesagem para ver o peso'}</p>
    </KpiTile>
    <KpiTile label="Biomassa viva" value={v(t && t.biomass_kg > 0 ? `${number(t.biomass_kg, 1)} kg` : dash)} icon={<Gauge />} iconClass="bg-[#E8F0FB] text-[#3B6FB8]" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t?.value !== null && t?.value !== undefined ? `≈ ${money(t.value)} ao preço do kg` : price ? 'Aves vivas × último peso' : 'Defina o preço do kg para ver o valor'}</p>
    </KpiTile>
    <KpiTile label="Conversão alimentar (CA)" value={v(t?.fcr ? number(t.fcr, 2) : dash)} icon={<Wheat />} iconClass="bg-[#FDF1E3] text-[#B85F0A]" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t?.fcr ? 'kg de ração por kg de peso vivo (aprox.)' : 'Precisa de ração e pesagem registadas'}</p>
    </KpiTile>
    <KpiTile label="Mortalidade acumulada" value={v(t?.mortality_pct !== null && t?.mortality_pct !== undefined ? `${number(t.mortality_pct, 2)}%` : dash)} icon={<Percent />} iconClass="bg-[#FCEBEC] text-[#D96970]" tone="pink" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t ? `${number(t.deaths_period)} aves mortas no período escolhido` : ''}</p>
    </KpiTile>
    <KpiTile label="Índice EPEF" value={v(t?.epef ? number(t.epef) : dash)} icon={<Gauge />} iconClass="bg-[#F0E9FB] text-[#7A55B8]" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{t?.epef ? 'Viabilidade × peso ÷ (idade × CA). Quanto maior, melhor' : 'Precisa de CA, peso e idade do lote'}</p>
    </KpiTile>
    <KpiTile label="Próximo abate" value={v(next ? shortDate(next.date) : (t?.reached_slaughter ?? 0) > 0 ? 'Já atingido' : dash)} icon={<CalendarClock />} iconClass="bg-[#E8F0FB] text-[#3B6FB8]" loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{next ? `Lote ${next.code} · daqui a ${next.days} dia(s)` : (t?.reached_slaughter ?? 0) > 0 ? `${t?.reached_slaughter} lote(s) já com o peso de abate` : 'Precisa do peso de abate da linhagem e 2 pesagens'}</p>
    </KpiTile>
    <KpiTile label="Resultado estimado hoje" value={v(result !== null ? money(result) : dash)} icon={<Wallet />} iconClass="bg-[#F0E9FB] text-[#7A55B8]" tone={result !== null && result < 0 ? 'pink' : 'default'} loading={loading}>
      <p className="text-xs text-[#9AA4BA]">{result !== null ? `Valor da biomassa − custos do lote${t?.cost_per_kg ? ` · custo ${money(t.cost_per_kg)}/kg` : ''}` : 'Precisa do preço do kg e de custos registados no lote'}</p>
    </KpiTile>
  </div>
}

// ───────────────────────── Preço do kg ─────────────────────────
export function BroilerPriceBar({ price, onSaved }: { price: number | null; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const clean = text.trim().replace(',', '.')
    const value = clean === '' ? null : Number(clean)
    if (value !== null && (!Number.isFinite(value) || value < 0)) { setError('Indique um número igual ou maior que 0 (por exemplo 180).'); return }
    setSaving(true); setError(null)
    try {
      const response = await fetch(BROILERS_ENDPOINT, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ broiler_price_kg: value }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) { setError(String(body?.error || 'Não foi possível guardar o preço.')); return }
      setEditing(false)
      onSaved()
    } catch { setError('Não foi possível guardar o preço. Tente outra vez.') } finally { setSaving(false) }
  }

  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[#E3E9F5] bg-white px-4 py-3 text-sm">
    <span className="inline-flex items-center gap-2 font-semibold text-[#3A4256]"><Tag className="h-4 w-4 text-brand-ink" aria-hidden="true" />Preço do kg de frango</span>
    {editing
      ? <>
        <label className="sr-only" htmlFor="broiler-price">Preço do kg (MZN)</label>
        <input id="broiler-price" inputMode="decimal" autoFocus value={text} onChange={(event) => setText(event.target.value)} placeholder="MZN por kg" className="h-9 w-36 rounded-lg border border-[#D5DDEE] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" />
        <button type="button" disabled={saving} onClick={() => void save()} className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'A guardar…' : 'Guardar'}</button>
        <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-lg border border-[#D5DDEE] px-4 text-xs font-semibold text-[#3A4256] hover:bg-[#F4F7FE]">Cancelar</button>
      </>
      : <>
        <span className="tabular-nums text-[#272D3B]">{price ? money(price) : <span className="text-[#9AA4BA]">não definido</span>}</span>
        <button type="button" onClick={() => { setText(price ? String(price).replace('.', ',') : ''); setError(null); setEditing(true) }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink hover:underline"><Pencil className="h-3.5 w-3.5" aria-hidden="true" />{price ? 'Alterar' : 'Definir'}</button>
        <span className="text-xs text-[#9AA4BA]">Usado no valor da biomassa e nas perdas do painel.</span>
      </>}
    {error && <p role="alert" className="w-full text-xs text-[#C0383F]">{error}</p>}
  </div>
}

// ───────────────────────── Curva de crescimento ─────────────────────────
const LINE_COLORS = ['#2D62ED', '#00A9C9', '#7A55B8', '#1E9E7E', '#B85F0A', '#E5006E']

export function BroilerGrowthChart({ data }: { data: BroilersData | null }) {
  const growth = data?.growth
  const { rows, series } = useMemo(() => {
    if (!growth) return { rows: [] as Record<string, number | null>[], series: [] as { key: string; code: string }[] }
    const maxAge = Math.max(0, ...growth.batches.flatMap((batch) => batch.points.map((point) => point.age)))
    const ages = new Set<number>()
    for (const batch of growth.batches) for (const point of batch.points) ages.add(point.age)
    for (const point of growth.standard) if (point.age <= maxAge + 7) ages.add(point.age)
    const stdAt = new Map(growth.standard.map((point) => [point.age, point.value]))
    const list = [...ages].sort((a, b) => a - b).map((age) => {
      const row: Record<string, number | null> = { age, std: stdAt.get(age) ?? null }
      for (const batch of growth.batches) row[`b_${batch.id}`] = batch.points.find((point) => point.age === age)?.grams ?? null
      return row
    })
    return { rows: list, series: growth.batches.map((batch) => ({ key: `b_${batch.id}`, code: batch.code })) }
  }, [growth])

  const empty = !series.length
  return <div>
    <h3 className="text-base font-bold text-[#272D3B]">Curva de crescimento</h3>
    <p className="mt-1 text-xs text-[#6B7488]">Peso médio (g) por idade do lote, contra o padrão da linhagem{growth?.standard.length ? '' : ' (preencha os padrões em Configuração para o ver)'}.</p>
    <div className="mt-4 h-[300px]">
      {empty ? <div className="flex h-full items-center justify-center rounded-lg bg-[#F4F7FE] px-4 text-center text-sm text-[#6B7488]">Ainda não há pesagens registadas nos lotes de corte.</div>
        : <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="age" type="number" domain={['dataMin', 'dataMax']} tick={{ fill: CHART_COLORS.tick, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART_COLORS.grid }} label={{ value: 'Idade (dias)', position: 'insideBottom', offset: -2, fill: CHART_COLORS.tick, fontSize: 11 }} height={36} />
            <YAxis tick={{ fill: CHART_COLORS.tick, fontSize: 11 }} tickLine={false} axisLine={false} width={54} tickFormatter={(value) => `${number(Number(value))} g`} />
            <Tooltip formatter={(value, name) => [`${number(Number(value))} g`, String(name)]} labelFormatter={(label) => `${label} dias`} contentStyle={{ borderRadius: 12, border: '1px solid #E3E9F5', fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {growth?.slaughter_target_g ? <ReferenceLine y={growth.slaughter_target_g} stroke="#B85F0A" strokeDasharray="4 4" label={{ value: `Abate ${number(growth.slaughter_target_g)} g`, fill: '#B85F0A', fontSize: 11, position: 'insideTopLeft' }} /> : null}
            {growth?.standard.length ? <Line type="monotone" dataKey="std" name="Padrão" stroke="#9AA4BA" strokeDasharray="6 4" strokeWidth={2} dot={false} connectNulls /> : null}
            {series.map((item, index) => <Line key={item.key} type="monotone" dataKey={item.key} name={`Lote ${item.code}`} stroke={LINE_COLORS[index % LINE_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />)}
          </LineChart>
        </ResponsiveContainer>}
    </div>
  </div>
}

export function GrowthCard({ data }: { data: BroilersData | null }) {
  return <ChartCard><BroilerGrowthChart data={data} /></ChartCard>
}

// ───────────────────────── Tabela de lotes ─────────────────────────
const LEVEL_CHIP: Record<BroilerBatchRow['level'], string> = {
  ok: 'bg-[#E1F7F0] text-[#1E7F66]', warn: 'bg-[#FDF1E3] text-[#B85F0A]', bad: 'bg-[#FCEBEC] text-[#C0383F]',
  nodata: 'bg-[#F1F3F7] text-[#6B7488]', finished: 'bg-[#E8F0FB] text-[#3B6FB8]',
}

function projectionText(row: BroilerBatchRow) {
  if (row.status !== 'active') return dash
  if (row.projection?.kind === 'reached') return 'Peso atingido'
  if (row.projection?.kind === 'date') return `${shortDate(row.projection.date)} (${row.projection.days} d)`
  return dash
}

export function BroilerBatchTable({ rows, selected, onSelect, actions, compact = false }: {
  rows: BroilerBatchRow[]; selected?: string | null; onSelect?: (id: string | null) => void; actions?: (row: BroilerBatchRow) => ReactNode; compact?: boolean
}) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-[#D5DDEE] bg-white px-5 py-8 text-center text-sm text-[#6B7488]">Não há lotes de frangos de corte neste período. <Link href="/modules/batches/create" className="font-semibold text-brand-ink underline">Criar lote</Link></p>
  const th = 'whitespace-nowrap px-3 py-3 text-left'
  const td = 'whitespace-nowrap px-3 py-3 tabular-nums'
  return <div className="overflow-hidden rounded-[20px] bg-white shadow-card">
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-[#F4F7FE] text-xs uppercase tracking-wide text-[#6B7488]">
          <tr><th className={th}>Lote</th><th className={th}>Estado</th><th className={th}>Idade</th><th className={th}>Aves vivas</th><th className={th}>Mortalidade</th><th className={th}>Peso médio</th>{!compact && <th className={th}>Ganho/dia</th>}<th className={th}>CA</th><th className={th}>EPEF</th>{!compact && <th className={th}>Ração</th>}<th className={th}>Abate previsto</th>{actions && <th className={th}><span className="sr-only">Ações</span></th>}</tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isSelected = selected === row.id
            return <tr key={row.id} className={`border-t border-[#EDF1FB] ${isSelected ? 'bg-brand-tint/60' : 'hover:bg-[#F4F7FE]'}`}>
              <td className={`${td} font-semibold text-[#272D3B]`}>
                {onSelect ? <button type="button" aria-pressed={isSelected} onClick={() => onSelect(isSelected ? null : row.id)} className="text-left text-brand-ink hover:underline" title="Filtrar a página por este lote">{row.code}</button> : <Link href={`/modules/batches/${row.id}/registos`} className="text-brand-ink hover:underline">{row.code}</Link>}
                {row.genetics && <span className="block text-xs font-normal text-[#9AA4BA]">{row.genetics}</span>}
              </td>
              <td className={td}><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${LEVEL_CHIP[row.level]}`}>{row.level_label}</span></td>
              <td className={td}>{row.age_days !== null ? `${row.age_days} d` : dash}{row.phase && <span className="block text-xs text-[#9AA4BA]">{row.phase}</span>}</td>
              <td className={td}>{number(row.alive)}<span className="block text-xs text-[#9AA4BA]">de {number(row.initial)}</span></td>
              <td className={td}>{row.mortality_pct !== null ? `${number(row.mortality_pct, 2)}%` : dash}<span className="block text-xs text-[#9AA4BA]">{number(row.dead)} mortas</span></td>
              <td className={td}>{row.last_weight_g !== null ? `${number(row.last_weight_g)} g` : dash}
                {row.weight_diff_pct !== null ? <span className={`block text-xs font-semibold ${row.weight_diff_pct >= 0 ? 'text-[#1E9E7E]' : 'text-[#D96970]'}`}>{row.weight_diff_pct > 0 ? '+' : ''}{number(row.weight_diff_pct, 1)}% vs padrão</span> : row.last_weight_date ? <span className="block text-xs text-[#9AA4BA]">{shortDate(row.last_weight_date)}</span> : null}</td>
              {!compact && <td className={td}>{row.gain_g_day !== null ? `${number(row.gain_g_day, 1)} g` : dash}</td>}
              <td className={td}>{row.fcr !== null ? number(row.fcr, 2) : dash}</td>
              <td className={td}>{row.epef !== null ? number(row.epef) : dash}</td>
              {!compact && <td className={td}>{row.feed_total_kg > 0 ? `${number(row.feed_total_kg, 1)} kg` : dash}{row.feed_g_bird_day !== null && <span className="block text-xs text-[#9AA4BA]">{row.feed_g_bird_day} g/ave/dia</span>}</td>}
              <td className={td}>{projectionText(row)}</td>
              {actions && <td className={`${td} text-right`}>{actions(row)}</td>}
            </tr>
          })}
        </tbody>
      </table>
    </div>
  </div>
}