'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Area, Bar, Brush, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Check, ChevronDown } from 'lucide-react'
import { CHART_COLORS, TOOLTIP_STYLE } from '@/components/charts/area-dot-chart'

export type TimelinePoint = { date: string; value: number | null }
type Kind = 'line' | 'area' | 'bar'

const KINDS: { key: Kind; label: string }[] = [
  { key: 'area', label: 'Área' },
  { key: 'line', label: 'Linha' },
  { key: 'bar', label: 'Barras' },
]

type Props = {
  title: string
  subtitle?: string
  /** Série diária completa do período escolhido. O deslizador em baixo serve para afinar o intervalo dentro dela. */
  data: TimelinePoint[]
  unit?: string
  valueLabel?: string
  decimals?: number
  /** "sum" soma o período (ovos, ração); "last" mostra o último valor como principal. */
  empty?: string
  height?: number
  color?: string
  /** Falso para valores que não se somam (por exemplo percentagens): esconde o "Total do período". */
  showTotal?: boolean
}

const fmt = (value: number, decimals: number) => value.toLocaleString('pt-MZ', { minimumFractionDigits: 0, maximumFractionDigits: decimals })
const dayLabel = (iso: string, withYear: boolean) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-MZ', withYear ? { day: '2-digit', month: 'short', year: '2-digit' } : { day: '2-digit', month: 'short' })

/** Gráfico temporal no estilo "Stock Timeline": painel de números à esquerda, menu de tipo de gráfico e deslizador de datas por baixo. */
export function TimelineChart({ title, subtitle, data, unit = '', valueLabel = 'Valor', decimals = 0, empty = 'Ainda não há dados neste período.', height = 300, color = CHART_COLORS.production, showTotal = true }: Props) {
  const [kind, setKind] = useState<Kind>('area')
  const [menu, setMenu] = useState(false)
  const [slice, setSlice] = useState<[number, number] | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const years = new Set(data.map((p) => p.date.slice(0, 4))).size > 1
  const rows = useMemo(() => data.map((p) => ({ ...p, label: dayLabel(p.date, years) })), [data, years])
  const signature = `${data[0]?.date}|${data[data.length - 1]?.date}|${data.length}`

  // Mudou o período (ou os dados): o deslizador volta a abranger tudo.
  useEffect(() => { setSlice(null) }, [signature])
  useEffect(() => {
    if (!menu) return
    const close = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenu(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [menu])

  const hasData = rows.some((r) => typeof r.value === 'number')
  const start = Math.min(slice?.[0] ?? 0, Math.max(0, rows.length - 1))
  const end = Math.min(slice?.[1] ?? rows.length - 1, rows.length - 1)
  const visible = rows.slice(start, end + 1)
  const nums = visible.map((r) => r.value).filter((v): v is number => typeof v === 'number')
  const total = nums.reduce((a, b) => a + b, 0)
  const last = [...visible].reverse().find((r) => typeof r.value === 'number')
  const stats = [
    { label: 'Último registo', value: last ? `${fmt(last.value as number, decimals)}${unit}` : '—', note: last ? dayLabel(last.date, true) : undefined, hero: true },
    ...(showTotal ? [{ label: 'Total do período', value: nums.length ? `${fmt(total, decimals)}${unit}` : '—', note: undefined as string | undefined, hero: false }] : []),
    { label: showTotal ? 'Média por dia' : 'Média do período', value: nums.length ? `${fmt(total / nums.length, decimals)}${unit}` : '—', note: nums.length ? `${nums.length} ${nums.length === 1 ? 'dia' : 'dias'} com registo` : undefined },
    { label: 'Mínimo – Máximo', value: nums.length ? `${fmt(Math.min(...nums), decimals)} – ${fmt(Math.max(...nums), decimals)}` : '—' },
  ]

  const dots = visible.length <= 31
  const tooltipStyle = TOOLTIP_STYLE
  const tick = { fontSize: 11, fill: CHART_COLORS.tick }
  const kindLabel = KINDS.find((k) => k.key === kind)!.label

  return <div>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold leading-tight text-foreground">{title}</h3>
        {subtitle && <p className="mt-1 text-xs text-[#737B72]">{subtitle}</p>}
      </div>
      <div ref={menuRef} className="relative">
        <button type="button" aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu((open) => !open)}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-3 text-xs font-medium text-[#737B72] transition hover:bg-[#EDF2E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
          Gráfico: <span className="font-semibold text-[#292F29]">{kindLabel}</span><ChevronDown className={`h-3.5 w-3.5 transition ${menu ? 'rotate-180' : ''}`} />
        </button>
        {menu && <ul role="listbox" aria-label="Tipo de gráfico" className="absolute right-0 z-30 mt-1 w-40 overflow-hidden rounded-md border border-[#E5E8E2] bg-white py-1 text-xs shadow-md">
          {KINDS.map((item) => <li key={item.key} role="option" aria-selected={item.key === kind}>
            <button type="button" onClick={() => { setKind(item.key); setMenu(false) }}
              className={`flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium ${item.key === kind ? 'bg-primary text-white' : 'text-[#292F29] hover:bg-[#EDF2E8]'}`}>
              <span className="w-3">{item.key === kind && <Check className="h-3 w-3" />}</span>{item.label}
            </button>
          </li>)}
        </ul>}
      </div>
    </div>

    {!hasData ? <div className="mt-4 flex items-center justify-center rounded-lg border border-dashed border-[#E5E8E2] bg-[#F8F9F6] px-4 text-center text-sm text-[#737B72]" style={{ height }}>{empty}</div>
      : <div className="mt-4 grid gap-4 lg:grid-cols-[11.5rem_minmax(0,1fr)]">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-[#E5E8E2] lg:grid-cols-1 lg:border-r lg:pr-4">
          {stats.map((stat) => <div key={stat.label} className={stat.hero ? 'col-span-2 lg:col-span-1' : ''}>
            <dt className="text-xs font-medium text-muted-foreground">{stat.label}</dt>
            <dd className="mt-1 text-[17px] font-semibold leading-tight tabular-nums text-[#292F29]">{stat.value}</dd>
            {stat.note && <p className="text-[11px] text-[#737B72]">{stat.note}</p>}
          </div>)}
        </dl>

        <div className="min-w-0">
          <div style={{ height }} role="img" aria-label={`${title}: ${visible.length} dias, de ${visible[0]?.label ?? ''} a ${visible[visible.length - 1]?.label ?? ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: '#E5E8E2' }} minTickGap={24} />
                <YAxis width={44} tick={tick} tickLine={false} axisLine={false} domain={[0, 'auto']} allowDecimals={decimals > 0} tickFormatter={(v: number) => fmt(v, decimals)} />
                <Tooltip cursor={{ stroke: CHART_COLORS.areaLine }} contentStyle={tooltipStyle} formatter={(value) => [`${fmt(Number(value), decimals)}${unit}`, valueLabel]} labelFormatter={(_, payload) => payload?.[0]?.payload?.date ? dayLabel(payload[0].payload.date, true) : ''} />
                {kind === 'area' && <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.08} connectNulls={!dots} isAnimationActive={false}
                  dot={dots ? { r: 3, fill: color, stroke: color } : false} activeDot={{ r: 5, fill: color, stroke: '#fff', strokeWidth: 2 }} />}
                {kind === 'line' && <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} connectNulls={!dots} isAnimationActive={false}
                  dot={dots ? { r: 3, fill: color, stroke: color } : false} activeDot={{ r: 5, fill: color, stroke: '#fff', strokeWidth: 2 }} />}
                {kind === 'bar' && <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />}
                {/* Deslizador de datas: arrastar as pontas ou a janela para escolher o intervalo. */}
                <Brush key={signature} dataKey="label" height={30} travellerWidth={10} stroke={color} fill="#F8F9F6"
                  startIndex={0} endIndex={Math.max(0, rows.length - 1)} onChange={(r) => { if (typeof r.startIndex === 'number' && typeof r.endIndex === 'number') setSlice([r.startIndex, r.endIndex]) }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-center text-[11px] text-[#737B72]">Arraste as pontas do deslizador para escolher as datas · {visible[0]?.label} a {visible[visible.length - 1]?.label}</p>
        </div>
      </div>}
  </div>
}
