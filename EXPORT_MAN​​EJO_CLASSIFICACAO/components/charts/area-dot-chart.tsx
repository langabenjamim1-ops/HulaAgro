'use client'

import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// Identidade institucional HULA AGRO: verde profundo, superfícies neutras e grelha discreta.
export const CHART_COLORS = {
  navy: '#292F29', accent: '#34472D', tan: '#737B72', area: '#EDF2E8', areaLine: '#A8B69B', grid: '#E5E8E2', tick: '#737B72',
  // Semântica fixa: a mesma cor significa sempre a mesma coisa em todo o produto.
  production: '#536B3F', revenue: '#34845A', expenses: '#D69A36', mortality: '#C65353', consumption: '#87977A', secondary: '#7A8DA0',
}

/** Dica (tooltip) comum a todos os gráficos. */
export const TOOLTIP_STYLE = { borderRadius: 8, border: '1px solid #E5E8E2', fontSize: 12, boxShadow: '0 2px 8px rgba(41,47,41,0.08)', padding: '8px 10px' } as const

export type AreaDotPoint = { label: string; value: number | null; target?: number | null }
export type ChartOption = { key: string; label: string }

type Props = {
  title?: string
  subtitle?: string
  data: AreaDotPoint[]
  /** Sufixo para valores no eixo e na dica, por exemplo "%" ou " g". */
  unit?: string
  valueLabel?: string
  targetLabel?: string
  decimals?: number
  height?: number
  /** Versão mais pequena (título menor, altura 220) para cartões dentro de outras páginas. */
  compact?: boolean
  empty?: string
  options?: ChartOption[]
  activeOption?: string
  onOptionChange?: (key: string) => void
}


function format(value: unknown, decimals: number, unit: string) {
  const n = Number(value)
  return Number.isFinite(n) ? `${n.toLocaleString('pt-MZ', { maximumFractionDigits: decimals })}${unit}` : '—'
}

export function AreaDotChart({ title, subtitle, data, unit = '', valueLabel = 'Valor', targetLabel = 'Padrão', decimals = 1, height, compact = false, empty = 'Ainda não há dados neste período.', options, activeOption, onOptionChange }: Props) {
  const chartHeight = height ?? (compact ? 220 : 280)
  const values = data.flatMap((point) => [point.value, point.target]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  const hasData = data.some((point) => typeof point.value === 'number')
  const hasTarget = data.some((point) => typeof point.target === 'number')
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 0
  const crossesZero = min < 0 && max > 0

  return <div>
    {title && <h3 className="text-base font-semibold leading-tight tracking-tight text-foreground">{title}</h3>}
    {subtitle && <p className="mt-1 text-xs text-[#737B72]">{subtitle}</p>}

    {options && options.length > 1 && <div className="mt-4 flex items-center justify-center gap-2" role="group" aria-label="Período">
      {options.map((option) => {
        const active = option.key === activeOption
        return <button key={option.key} type="button" aria-pressed={active} onClick={() => onOptionChange?.(option.key)}
          className="rounded-md px-5 py-2 text-sm font-medium transition"
          style={active ? { background: CHART_COLORS.accent, color: '#fff', boxShadow: 'none' } : { color: CHART_COLORS.tan }}>{option.label}</button>
      })}
    </div>}

    <div className={compact ? 'mt-2' : 'mt-4'} style={{ height: chartHeight }}>
      {!hasData ? <div className="flex h-full items-center justify-center rounded-lg bg-[#F8F9F6] px-4 text-center text-sm text-[#737B72]">{empty}</div>
        : <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" height={58} angle={-45} textAnchor="end" tickMargin={6} interval={Math.max(0, Math.ceil(data.length / 12) - 1)}
              tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: '#D0D6CB' }} />
            <YAxis width={44} domain={min < 0 ? ['auto', 'auto'] : [0, 'auto']} tickFormatter={(v) => format(v, decimals, '')}
              tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} />
            {crossesZero && <ReferenceLine y={0} stroke="#D0D6CB" />}
            <Tooltip cursor={{ stroke: CHART_COLORS.areaLine }}
              contentStyle={TOOLTIP_STYLE}
              formatter={(value, name) => [format(value, decimals, unit), name === 'target' ? targetLabel : valueLabel]} />
            <Area type="monotone" dataKey="value" baseValue={0} fill={CHART_COLORS.area} fillOpacity={1} stroke={CHART_COLORS.areaLine} strokeWidth={1} connectNulls={false}
              dot={{ r: 3.5, fill: CHART_COLORS.navy, fillOpacity: 1, stroke: CHART_COLORS.navy }} activeDot={{ r: 5, fill: CHART_COLORS.navy, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            {hasTarget && <Line type="monotone" dataKey="target" stroke={CHART_COLORS.tan} strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>}
    </div>
    {hasData && hasTarget && <p className="mt-2 flex items-center justify-center gap-4 text-xs text-[#737B72]">
      <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full" style={{ background: CHART_COLORS.navy }} />{valueLabel}</span>
      <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: CHART_COLORS.tan }} />{targetLabel}</span>
    </p>}
  </div>
}
