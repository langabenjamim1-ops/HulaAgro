'use client'

import { useId, type ReactNode } from 'react'
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip, YAxis } from 'recharts'
import { TOOLTIP_STYLE as BASE_TOOLTIP } from '@/components/charts/area-dot-chart'

/** Paleta do novo painel. */
export const BRAND = { forest: '#34472F', olive: '#536B3F', page: '#F7F8F5', line: '#E5E8E2', ink: '#292F29', muted: '#737B72' } as const
export const DONUT_PALETTE = ['#34472F', '#536B3F', '#87977A', '#C4D3B7', '#D69A36', '#7A8DA0']

/** Dica dos gráficos: um pouco maior e mais arejada, como nos cartões de referência. */
export const TOOLTIP_STYLE = { ...BASE_TOOLTIP, borderRadius: 10, padding: '10px 14px', fontSize: 13, boxShadow: '0 6px 20px rgba(31,59,43,0.12)' } as const

/** Cartão: sombra suave e ligeira elevação ao passar o rato. */
const cardHover = 'transition-[box-shadow,border-color] duration-200 hover:border-[#D3DACD] hover:shadow-[0_6px_20px_rgba(31,59,43,0.08)]'
export const panelClass = `flex h-full min-w-0 flex-col rounded-xl border border-[#E5E8E2] bg-white p-5 shadow-[0_1px_3px_rgba(31,59,43,0.05)] ${cardHover}`

/** Cartão branco com cabeçalho (ícone + título + acção opcional). */
export function Panel({ title, icon, action, children, className = '', label }: { title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; label?: string }) {
  return <article aria-label={label ?? title} className={`${panelClass} ${className}`}>
    <header className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex min-w-0 items-center gap-2.5 text-base font-semibold text-[#292F29]">
        {icon && <span className="shrink-0 text-[#34472F] [&>svg]:h-5 [&>svg]:w-5" aria-hidden="true">{icon}</span>}
        <span className="truncate">{title}</span>
      </h3>
      {action}
    </header>
    {children}
  </article>
}

/** Mini-gráfico de área sem eixos; só desenha se houver pelo menos 2 valores reais. */
export function Sparkline({ values, color, height = 44 }: { values: (number | null)[]; color: string; height?: number }) {
  const gradient = `spark-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const points = values.filter((v): v is number => typeof v === 'number').map((v, i) => ({ i, v }))
  if (points.length < 2) return <div style={{ height }} aria-hidden="true" />
  return <div style={{ height }} aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
    <AreaChart data={points} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.3} /><stop offset="100%" stopColor={color} stopOpacity={0.02} /></linearGradient></defs>
      <YAxis hide domain={['dataMin', 'dataMax']} />
      <Area type="monotone" dataKey="v" baseValue="dataMin" stroke={color} strokeWidth={1.75} fill={`url(#${gradient})`} dot={false} isAnimationActive={false} />
    </AreaChart>
  </ResponsiveContainer></div>
}

/** Indicador principal: ícone, nome, valor grande, linha de contexto e mini-gráfico. */
export function HeroKpi({ label, icon, tint, ink, value, unit, loading, trend, color, children }: {
  label: string; icon: ReactNode; tint: string; ink: string; value: ReactNode; unit?: string; loading?: boolean; trend?: (number | null)[]; color: string; children?: ReactNode
}) {
  return <article aria-label={label} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#E5E8E2] bg-white p-5 shadow-[0_1px_3px_rgba(31,59,43,0.05)] ${cardHover}`}>
    <div className="flex items-start gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl [&>svg]:h-7 [&>svg]:w-7" style={{ background: tint, color: ink }} aria-hidden="true">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-[#292F29]">{label}</p>
        <p className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap text-[30px] font-bold leading-none tracking-tight tabular-nums text-[#292F29]">
          {value}{unit && value !== '—' && <span className="text-[13px] font-normal text-[#737B72]">{unit}</span>}
        </p>
      </div>
    </div>
    <div className="mt-3 min-h-[2.5rem] text-xs leading-snug text-[#737B72]">
      {loading ? <span className="inline-block h-3 w-24 animate-pulse rounded bg-[#EDF0EA]" aria-label="A carregar" /> : children}
    </div>
    <div className="-mx-5 -mb-5 mt-2"><Sparkline values={loading ? [] : trend ?? []} color={color} height={44} /></div>
  </article>
}

export type DonutItem = { key: string; name: string; value: number }

/** Rosca com total ao centro e legenda (nome, valor, percentagem). */
export function DonutBreakdown({ items, total, centerValue, centerLabel, format, ariaLabel }: { items: DonutItem[]; total: number; centerValue: string; centerLabel: string; format: (value: number) => string; ariaLabel: string }) {
  return <div className="flex flex-1 flex-wrap items-center justify-center gap-x-5 gap-y-4">
    <div className="relative aspect-square w-[8.5rem] shrink-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={items} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="96%" paddingAngle={1} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
            {items.map((item, index) => <Cell key={item.key} fill={DONUT_PALETTE[index % DONUT_PALETTE.length]} />)}
          </Pie>
          <ChartTooltip contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [format(Number(value)), String(name)]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-bold leading-tight tabular-nums text-[#292F29]">{centerValue}</span>
        <span className="text-[11px] leading-tight text-[#737B72]">{centerLabel}</span>
      </div>
    </div>
    <ul className="min-w-[8rem] flex-1 space-y-2.5 text-[13px]">
      {items.map((item, index) => <li key={item.key} className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DONUT_PALETTE[index % DONUT_PALETTE.length] }} aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block truncate text-[#292F29]" title={item.name}>{item.name}</span><span className="block text-[11px] tabular-nums text-[#737B72]">{format(item.value)}</span></span>
        <span className="font-semibold tabular-nums text-[#292F29]">{total > 0 ? ((item.value / total) * 100).toLocaleString('pt-MZ', { maximumFractionDigits: 0 }) : 0}%</span>
      </li>)}
    </ul>
  </div>
}

/** Selector segmentado. `md` é o filtro principal (verde quando activo); `sm` é o pequeno dentro dos cartões. */
export function Segmented<T extends string>({ options, value, onChange, label, size = 'sm' }: { options: { key: T; label: string }[]; value: T; onChange: (key: T) => void; label: string; size?: 'sm' | 'md' }) {
  const md = size === 'md'
  return <div role="tablist" aria-label={label} className={md ? 'inline-flex max-w-full overflow-x-auto rounded-xl border border-[#E5E8E2] bg-white p-1 shadow-[0_1px_2px_rgba(31,59,43,0.04)]' : 'inline-flex rounded-lg bg-[#F1F3EF] p-0.5'}>
    {options.map((option) => <button key={option.key} role="tab" type="button" aria-selected={option.key === value} onClick={() => onChange(option.key)}
      className={md
        ? `h-9 shrink-0 whitespace-nowrap rounded-lg px-4 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#536B3F]/40 ${option.key === value ? 'bg-[#34472F] text-white shadow-sm' : 'text-[#292F29] hover:bg-[#EDF2E8]'}`
        : `h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${option.key === value ? 'bg-white text-[#292F29] shadow-[0_1px_2px_rgba(41,47,41,0.08)]' : 'text-[#737B72] hover:text-[#292F29]'}`}>{option.label}</button>)}
  </div>
}

export const initialsOf = (name: string | null) => (name ? name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') : '')

/** "há 5 min", "há 2 h" ou a data, a partir de uma data ISO ou de um objecto Date. */
export function timeAgo(value: string | Date | null | undefined, now = Date.now()) {
  if (!value) return null
  const time = (value instanceof Date ? value : new Date(value)).getTime()
  if (!Number.isFinite(time)) return null
  const minutes = Math.max(0, Math.round((now - time) / 60000))
  if (minutes < 1) return 'agora mesmo'
  if (minutes < 60) return `há ${minutes} min`
  if (minutes < 1440) return `há ${Math.round(minutes / 60)} h`
  return new Date(time).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
}
