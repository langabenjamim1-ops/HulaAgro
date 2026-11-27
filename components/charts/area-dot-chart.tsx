'use client'

import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// Estilo editorial: área bege, pontos azul-marinho, grelha clara, etiquetas inclinadas e título serifado.
export const CHART_COLORS = { navy: '#272D3B', accent: '#2D62ED', tan: '#6B7488', area: '#E3EBFD', areaLine: '#9DB5F7', grid: '#E3E9F5', tick: '#6B7488' }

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

const serif = { fontFamily: "var(--font-serif), Georgia, 'Times New Roman', serif" }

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
    {title && <h3 className={`${compact ? 'text-base' : 'text-xl'} font-bold leading-tight`} style={{ ...serif, color: CHART_COLORS.navy }}>{title}</h3>}
    {subtitle && <p className="mt-1 text-xs text-[#6B7488]">{subtitle}</p>}

    {options && options.length > 1 && <div className="mt-4 flex items-center justify-center gap-2" role="group" aria-label="Período">
      {options.map((option) => {
        const active = option.key === activeOption
        return <button key={option.key} type="button" aria-pressed={active} onClick={() => onOptionChange?.(option.key)}
          className="rounded-md px-5 py-2 text-sm font-medium transition"
          style={active ? { background: CHART_COLORS.accent, color: '#fff', boxShadow: '0 1px 3px rgba(45,98,237,.35)' } : { color: CHART_COLORS.tan }}>{option.label}</button>
      })}
    </div>}

    <div className={compact ? 'mt-2' : 'mt-4'} style={{ height: chartHeight }}>
      {!hasData ? <div className="flex h-full items-center justify-center rounded-lg bg-[#F4F7FE] px-4 text-center text-sm text-[#6B7488]">{empty}</div>
        : <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" height={58} angle={-45} textAnchor="end" tickMargin={6} interval={Math.max(0, Math.ceil(data.length / 12) - 1)}
              tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: '#D5DDEE' }} />
            <YAxis width={44} domain={min < 0 ? ['auto', 'auto'] : [0, 'auto']} tickFormatter={(v) => format(v, decimals, '')}
              tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} />
            {crossesZero && <ReferenceLine y={0} stroke="#D5DDEE" />}
            <Tooltip cursor={{ stroke: CHART_COLORS.areaLine }}
              contentStyle={{ borderRadius: 8, border: '1px solid #E3E9F5', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}
              formatter={(value, name) => [format(value, decimals, unit), name === 'target' ? targetLabel : valueLabel]} />
            <Area type="monotone" dataKey="value" baseValue={0} fill={CHART_COLORS.area} fillOpacity={1} stroke={CHART_COLORS.areaLine} strokeWidth={1} connectNulls={false}
              dot={{ r: 3.5, fill: CHART_COLORS.navy, fillOpacity: 1, stroke: CHART_COLORS.navy }} activeDot={{ r: 5, fill: CHART_COLORS.navy, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            {hasTarget && <Line type="monotone" dataKey="target" stroke={CHART_COLORS.tan} strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>}
    </div>
    {hasData && hasTarget && <p className="mt-2 flex items-center justify-center gap-4 text-xs text-[#6B7488]">
      <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full" style={{ background: CHART_COLORS.navy }} />{valueLabel}</span>
      <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: CHART_COLORS.tan }} />{targetLabel}</span>
    </p>}
  </div>
}
