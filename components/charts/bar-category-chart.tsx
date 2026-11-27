'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'

export type BarCategoryPoint = { name: string; value: number }

type Props = {
  title: string
  subtitle?: string
  data: BarCategoryPoint[]
  valueLabel?: string
  decimals?: number
  height?: number
  compact?: boolean
  empty?: string
}

const serif = { fontFamily: "var(--font-serif), Georgia, 'Times New Roman', serif" }

// Barras no mesmo estilo dos gráficos de área: azul-marinho, grelha clara, etiquetas inclinadas, título serifado.
export function BarCategoryChart({ title, subtitle, data, valueLabel = 'Registos', decimals = 0, height, compact = false, empty = 'Ainda não há dados neste período.' }: Props) {
  const chartHeight = height ?? (compact ? 220 : 280)
  return <div>
    <h3 className={`${compact ? 'text-base' : 'text-xl'} font-bold leading-tight`} style={{ ...serif, color: CHART_COLORS.navy }}>{title}</h3>
    {subtitle && <p className="mt-1 text-xs text-[#6B7488]">{subtitle}</p>}
    <div className={compact ? 'mt-2' : 'mt-4'} style={{ height: chartHeight }}>
      {data.length === 0 ? <div className="flex h-full items-center justify-center rounded-lg bg-[#F4F7FE] px-4 text-center text-sm text-[#6B7488]">{empty}</div>
        : <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} />
            <XAxis dataKey="name" interval={0} height={96} tickFormatter={(name: string) => name.length > 16 ? `${name.slice(0, 15)}…` : name} angle={-45} textAnchor="end" tickMargin={6}
              tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: '#D5DDEE' }} />
            <YAxis width={40} allowDecimals={decimals > 0} tick={{ fontSize: 12, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: CHART_COLORS.area, fillOpacity: 0.6 }}
              contentStyle={{ borderRadius: 8, border: '1px solid #E3E9F5', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}
              formatter={(value) => [Number(value).toLocaleString('pt-MZ', { maximumFractionDigits: decimals }), valueLabel]} />
            <Bar dataKey="value" fill={CHART_COLORS.navy} fillOpacity={1} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>}
    </div>
  </div>
}
