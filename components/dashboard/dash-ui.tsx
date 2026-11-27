'use client'

import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'

/** Altura da barra fixa de topo (contexto + período). Os cabeçalhos de secção ficam encostados por baixo dela. */
export const BAR_H = 'var(--dash-bar-h, 3.5rem)'

// ───────────────────────── Período ─────────────────────────
export type RangePreset = '1D' | '5D' | '1M' | '3M' | '6M' | '1A' | 'ALL' | 'custom'
export type Range = { preset: RangePreset; from: string; to: string }

export const RANGE_PRESETS: { key: Exclude<RangePreset, 'custom'>; label: string; title: string }[] = [
  { key: '1D', label: '1D', title: 'Hoje' },
  { key: '5D', label: '5D', title: 'Últimos 5 dias' },
  { key: '1M', label: '1M', title: 'Último mês' },
  { key: '3M', label: '3M', title: 'Últimos 3 meses' },
  { key: '6M', label: '6M', title: 'Últimos 6 meses' },
  { key: '1A', label: '1A', title: 'Último ano' },
  { key: 'ALL', label: 'Tudo', title: 'Todos os registos' },
]

/** Data de início usada só para pedir "Tudo" à API; no ecrã mostra-se o primeiro registo real. */
export const ALL_FROM = '2000-01-01'
const DAYS: Record<Exclude<RangePreset, 'custom' | 'ALL'>, number> = { '1D': 1, '5D': 5, '1M': 30, '3M': 90, '6M': 180, '1A': 365 }

export const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDaysIso = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days); return isoLocal(d) }

export function rangeFor(preset: Exclude<RangePreset, 'custom'>): Range {
  const to = isoLocal(new Date())
  return { preset, from: preset === 'ALL' ? ALL_FROM : addDaysIso(to, -(DAYS[preset] - 1)), to }
}

type RangeBarProps = {
  range: Range
  onChange: (range: Range) => void
  /** Primeiro dia com registos: é o que "Tudo" mostra no campo "De". */
  earliest?: string | null
  busy?: boolean
}

/** Botões 1D · 5D · 1M … + campos De/Até, como na barra de zoom da referência. */
export function RangeBar({ range, onChange, earliest, busy }: RangeBarProps) {
  const today = isoLocal(new Date())
  const shownFrom = range.preset === 'ALL' ? earliest || today : range.from
  const setDate = (key: 'from' | 'to', value: string) => {
    if (!value) return
    const next: Range = { ...range, from: shownFrom, preset: 'custom', [key]: value }
    if (next.from > next.to) { if (key === 'from') next.to = next.from; else next.from = next.to }
    onChange(next)
  }
  const field = 'h-8 w-[8.4rem] rounded-md border border-[#D5DDEE] bg-white px-2 text-xs tabular-nums text-[#272D3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="group" aria-label="Período">
    <CalendarDays className={`h-4 w-4 text-[#6B7488] ${busy ? 'animate-pulse text-primary' : ''}`} aria-hidden="true" />
    <div className="inline-flex overflow-hidden rounded-md border border-[#B9C6C3] bg-white">
      {RANGE_PRESETS.map((item, index) => {
        const active = range.preset === item.key
        return <button key={item.key} type="button" title={item.title} aria-pressed={active} onClick={() => onChange(rangeFor(item.key))}
          className={`h-8 min-w-[2.2rem] px-2.5 text-xs font-semibold transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${index > 0 ? 'border-l border-[#D5DDEE]' : ''} ${active ? 'text-white' : 'text-[#3A4256] hover:bg-[#EDF1FB]'}`}
          style={active ? { background: CHART_COLORS.accent } : undefined}>{item.label}</button>
      })}
    </div>
    <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7488]">
      <label htmlFor="range-from">De</label>
      <input id="range-from" type="date" value={shownFrom} max={range.to} onChange={(e) => setDate('from', e.target.value)} className={field} />
      <label htmlFor="range-to">Até</label>
      <input id="range-to" type="date" value={range.to} min={shownFrom} max={today} onChange={(e) => setDate('to', e.target.value)} className={field} />
    </span>
  </div>
}

// ───────────────────────── Cabeçalho de secção fixo ─────────────────────────
type SectionProps = { id?: string; title: string; badge?: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }

/**
 * Secção com cabeçalho que fica fixo (por baixo da barra de topo) enquanto se percorre o conteúdo dela,
 * e é empurrado pelo cabeçalho da secção seguinte. O sticky só funciona porque o cabeçalho é filho direto da <section>.
 */
export function Section({ id, title, badge, icon, right, children, className = '' }: SectionProps) {
  return <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={`relative ${className}`}>
    <div className="sticky z-20 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E9F5] bg-[#F4F7FE]/90 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-[#F4F7FE]/75 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" style={{ top: BAR_H }}>
      <h2 id={id ? `${id}-title` : undefined} className="flex items-center gap-2.5 text-[15px] font-extrabold uppercase tracking-wide" style={{ color: CHART_COLORS.navy }}>
        {icon && <span className="text-primary" aria-hidden="true">{icon}</span>}
        <span className="border-b-[3px] pb-0.5" style={{ borderColor: CHART_COLORS.navy }}>{title}</span>
        {badge && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none tracking-wider text-white">{badge}</span>}
      </h2>
      {right && <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7488]">{right}</div>}
    </div>
    {children}
  </section>
}

// ───────────────────────── Indicadores ─────────────────────────
export const tile = 'rounded-[20px] bg-white shadow-card'

export type TileTone = 'default' | 'blue' | 'pink' | 'violet'
type TileProps = { label: string; value: ReactNode; icon: ReactNode; iconClass: string; tone?: TileTone; loading?: boolean; children?: ReactNode }

// Cartões sólidos do kit xdDash: fundo colorido, texto branco. 'default' = cartão branco.
const TONES: Record<Exclude<TileTone, 'default'>, string> = {
  blue: 'bg-[#2D62ED]',
  pink: 'bg-[#E5006E]',
  violet: 'bg-[#7D00B5]',
}

/** Indicador: etiqueta pequena em cima, número grande, linha fina e notas por baixo. Use tone="blue|pink|violet" para o cartão colorido do kit. */
export function KpiTile({ label, value, icon, iconClass, tone = 'default', loading, children }: TileProps) {
  const solid = tone !== 'default'
  return <article className={`${solid ? `${TONES[tone]} rounded-[20px] shadow-card text-white` : tile} flex flex-col p-5`}>
    <div className="flex items-start justify-between gap-2">
      <p className={`text-[11px] font-semibold uppercase leading-snug tracking-wider ${solid ? 'text-white/85' : 'text-[#6B7488]'}`}>{label}</p>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] [&>svg]:h-4 [&>svg]:w-4 ${solid ? 'bg-white/20 text-white' : iconClass}`} aria-hidden="true">{icon}</span>
    </div>
    <p className="mt-3 whitespace-nowrap text-[28px] font-bold leading-none tracking-tight tabular-nums" style={{ color: solid ? '#FFFFFF' : CHART_COLORS.navy }}>{value}</p>
    <div className={`mt-3 border-t border-dotted pt-2 ${solid ? 'border-white/35 [&_*]:text-white/90!' : 'border-[#D5DDEE]'}`}>
      {loading ? <p className={`text-xs ${solid ? '' : 'text-[#9AA4BA]'}`}>A carregar…</p> : children}
    </div>
  </article>
}

/** Cartão de gráfico, com a mesma moldura dos indicadores. */
export function ChartCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <article className={`${tile} p-4 sm:p-5 ${className}`}>{children}</article>
}
