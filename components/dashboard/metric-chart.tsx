'use client'

import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'
import { TOOLTIP_STYLE } from '@/components/dashboard/dashboard-widgets'
import { EmptyNote } from '@/components/dashboard/dash-ui'

export type MetricPoint = { date: string; value: number | null }
export type MetricTab = { key: string; label: string; data: MetricPoint[]; unit: string; decimals?: number; color: string; empty: string; /** Eixo a começar perto do mínimo (séries estáveis como postura), em vez de zero. */ floor?: boolean; /** Mesmo número de pontos que `data`, alinhados por posição (período anterior). */ previous?: MetricPoint[] }

const fmt = (value: number, decimals: number) => value.toLocaleString('pt-MZ', { minimumFractionDigits: 0, maximumFractionDigits: decimals })
const day = (iso: string, year = false) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-MZ', year ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' })

/** Gráfico principal com selector de métrica: um só espaço grande em vez de vários gráficos pequenos. */
/** Sem `height`, o gráfico ocupa todo o espaço livre do cartão (mínimo 240 px); com `height`, usa essa altura fixa. */
export function MetricChart({ tabs, subtitle, height, compact = false, compare, onCompareChange, compareBusy }: { tabs: MetricTab[]; subtitle: string; height?: number; compact?: boolean; compare?: boolean; onCompareChange?: (on: boolean) => void; compareBusy?: boolean }) {
  const [active, setActive] = useState(tabs[0]?.key)
  const tab = tabs.find((item) => item.key === active) ?? tabs[0]
  const decimals = tab?.decimals ?? 0

  const stats = useMemo(() => {
    const nums = (tab?.data ?? []).map((p) => p.value).filter((v): v is number => typeof v === 'number')
    const total = nums.reduce((a, b) => a + b, 0)
    return { count: nums.length, total, avg: nums.length ? total / nums.length : 0, max: nums.length ? Math.max(...nums) : 0 }
  }, [tab])

  if (!tab) return null
  const showPrevious = Boolean(compare && tab.previous && tab.previous.some((p) => typeof p.value === 'number'))
  const rows = tab.data.map((p, i) => ({ ...p, label: day(p.date), prev: compare ? tab.previous?.[i]?.value ?? null : null }))

  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div role="tablist" aria-label="Métrica do gráfico" className="inline-flex max-w-full overflow-x-auto rounded-lg bg-muted p-0.5">
        {tabs.map((item) => <button key={item.key} role="tab" type="button" aria-selected={item.key === tab.key} onClick={() => setActive(item.key)}
          className={`h-8 shrink-0 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors ${item.key === tab.key ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(41,47,41,0.08)]' : 'text-muted-foreground hover:text-foreground'}`}>{item.label}</button>)}
      </div>
      <p className="text-xs text-muted-foreground">{compact && stats.count ? `Total ${fmt(stats.total, decimals)}${tab.unit} · média ${fmt(stats.avg, decimals)}${tab.unit} · ` : ''}{subtitle}</p>
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-4">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: tab.color }} aria-hidden="true" />Produção atual</span>
        {showPrevious && <span className="inline-flex items-center gap-1.5"><span className="inline-block w-4 border-t-2 border-dashed border-[#A3AAA0]" aria-hidden="true" />Período anterior</span>}
      </span>
      {onCompareChange && <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground"><input type="checkbox" checked={Boolean(compare)} onChange={(e) => onCompareChange(e.target.checked)} className="h-3.5 w-3.5 accent-[#34472F]" />Comparar com período anterior{compareBusy && <span className="font-normal text-muted-foreground">(a carregar…)</span>}</label>}
    </div>

    <div className={`mt-4 flex-wrap items-end gap-x-8 gap-y-2 ${compact ? 'hidden' : 'flex'}`}>
      <div>
        <p className="text-xs text-muted-foreground">Total do período</p>
        <p className="text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">{stats.count ? fmt(stats.total, decimals) : '—'}<span className="ml-1 text-sm font-normal text-muted-foreground">{stats.count ? tab.unit : ''}</span></p>
      </div>
      <div><p className="text-xs text-muted-foreground">Média por dia com registo</p><p className="text-base font-semibold tabular-nums text-foreground">{stats.count ? `${fmt(stats.avg, decimals)}${tab.unit}` : '—'}</p></div>
      <div><p className="text-xs text-muted-foreground">Máximo</p><p className="text-base font-semibold tabular-nums text-foreground">{stats.count ? `${fmt(stats.max, decimals)}${tab.unit}` : '—'}</p></div>
      <div><p className="text-xs text-muted-foreground">Dias com registo</p><p className="text-base font-semibold tabular-nums text-foreground">{stats.count}</p></div>
    </div>

    <div className={`relative ${compact ? 'mt-2' : 'mt-4'} ${height ? '' : compact ? 'min-h-[80px] flex-1' : 'min-h-[240px] flex-1'}`} style={height ? { height } : undefined}>
      <div className="absolute inset-0">
      {stats.count === 0 ? <EmptyNote height={height ?? (compact ? 80 : 240)}>{tab.empty}</EmptyNote> : <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: CHART_COLORS.grid }} minTickGap={32} />
          <YAxis width={48} tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} domain={tab.floor ? [(min: number) => Math.max(0, Math.floor(min * 0.9)), 'auto'] : [0, 'auto']} allowDecimals={decimals > 0} tickFormatter={(v: number) => fmt(v, decimals)} />
          <Tooltip cursor={{ stroke: CHART_COLORS.areaLine, strokeDasharray: '3 3' }} contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) => [`${fmt(Number(value), decimals)}${tab.unit}`, String(name)]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.date ? day(payload[0].payload.date, true) : ''} />
          <Area type="monotone" dataKey="value" name={tab.label} baseValue={tab.floor ? 'dataMin' : 0} stroke={tab.color} strokeWidth={2} fill={tab.color} fillOpacity={0.08} connectNulls dot={rows.length <= 31 ? { r: 3, fill: tab.color, stroke: '#fff', strokeWidth: 1.5 } : false} activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
          {showPrevious && <Line type="monotone" dataKey="prev" name="Período anterior" stroke="#A3AAA0" strokeWidth={1.75} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />}
        </ComposedChart>
      </ResponsiveContainer>}
      </div>
    </div>
  </div>
}