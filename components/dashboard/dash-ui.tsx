'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'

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

/** Botões 1D · 5D · 1M … + seletor opcional de datas De/Até. */
export function RangeBar({ range, onChange, earliest, busy }: RangeBarProps) {
  const [customOpen, setCustomOpen] = useState(range.preset === 'custom')
  const today = isoLocal(new Date())
  const shownFrom = range.preset === 'ALL' ? earliest || today : range.from
  const setDate = (key: 'from' | 'to', value: string) => {
    if (!value) return
    const next: Range = { ...range, from: shownFrom, preset: 'custom', [key]: value }
    if (next.from > next.to) { if (key === 'from') next.to = next.from; else next.from = next.to }
    onChange(next)
  }
  const field = 'h-8 w-[8rem] rounded-md border border-[#E5E8E2] bg-white px-2 text-xs tabular-nums text-[#292F29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30'

  return <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Período">
    <div className="inline-flex overflow-hidden rounded-md border border-[#E5E8E2] bg-white">
      {RANGE_PRESETS.map((item, index) => {
        const active = range.preset === item.key
        return <button key={item.key} type="button" title={item.title} aria-pressed={active} onClick={() => { setCustomOpen(false); onChange(rangeFor(item.key)) }}
          className={`h-8 min-w-[2.1rem] px-2.5 text-xs font-medium transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${index > 0 ? 'border-l border-[#E5E8E2]' : ''} ${active ? 'bg-primary text-white' : 'text-[#292F29] hover:bg-[#EDF2E8]'}`}>{item.label}</button>
      })}
    </div>
    <button
      type="button"
      onClick={() => setCustomOpen((open) => !open)}
      aria-expanded={customOpen || range.preset === 'custom'}
      title="Escolher datas personalizadas"
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-medium transition ${
        customOpen || range.preset === 'custom'
          ? 'border-primary/40 bg-[#EDF2E8] text-[#34472D]'
          : 'border-[#E5E8E2] bg-white text-[#737B72] hover:bg-[#F8F9F6] hover:text-[#292F29]'
      }`}
    >
      <CalendarDays className={`h-3.5 w-3.5 ${busy ? 'animate-pulse text-primary' : ''}`} aria-hidden="true" />
      <span className="sr-only">Datas</span>
    </button>
    {(customOpen || range.preset === 'custom') && (
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#737B72]">
        <label htmlFor="range-from">De</label>
        <input id="range-from" type="date" value={shownFrom} max={range.to} onChange={(e) => setDate('from', e.target.value)} className={field} />
        <label htmlFor="range-to">Até</label>
        <input id="range-to" type="date" value={range.to} min={shownFrom} max={today} onChange={(e) => setDate('to', e.target.value)} className={field} />
      </span>
    )}
  </div>
}

// ───────────────────────── Cabeçalho de secção ─────────────────────────
type SectionProps = { id?: string; title: string; badge?: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }

export function Section({ id, title, badge, icon, right, children, className = '' }: SectionProps) {
  return <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={`relative ${className}`}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 id={id ? `${id}-title` : undefined} className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
        {icon && <span className="text-muted-foreground" aria-hidden="true">{icon}</span>}
        <span>{title}</span>
        {badge && <span className="rounded-md bg-brand-tint px-1.5 py-0.5 text-xs font-medium leading-none text-brand-ink">{badge}</span>}
      </h2>
      {right && <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">{right}</div>}
    </div>
    {children}
  </section>
}

// ───────────────────────── Indicadores ─────────────────────────
export const tile = 'rounded-lg border border-border bg-card'

/** `pink` mantém-se por compatibilidade: indica um valor crítico (perda, prejuízo), sem pintar o cartão todo. */
export type TileTone = 'default' | 'blue' | 'pink' | 'violet'
type TileProps = { label: string; value: ReactNode; icon?: ReactNode; iconClass?: string; tone?: TileTone; loading?: boolean; children?: ReactNode; className?: string }

/** Indicador: nome, valor tabular e uma linha de contexto. O vermelho só aparece quando o valor é mesmo crítico. */
export function KpiTile({ label, value, icon, tone = 'default', loading, children, className = '' }: TileProps) {
  const critical = tone === 'pink'
  return <article className={`${tile} flex flex-col p-4 ${className}`}>
    <div className="flex items-start justify-between gap-2">
      <p className="text-[13px] font-medium leading-snug text-muted-foreground">{label}</p>
      {icon && <span className="shrink-0 text-text-muted [&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">{icon}</span>}
    </div>
    <p className={`mt-2 whitespace-nowrap text-[26px] font-semibold leading-none tracking-tight tabular-nums ${critical ? 'text-critical' : 'text-foreground'}`}>{value}</p>
    <div className="mt-2.5 min-h-4 text-xs text-muted-foreground">
      {loading ? <span className="inline-block h-3 w-24 animate-pulse rounded bg-muted" aria-label="A carregar" /> : children}
    </div>
  </article>
}

/** Variação percentual face ao período anterior. `upIsGood` diz se subir é bom (verde) ou mau (vermelho). */
export function Delta({ current, previous, upIsGood, label }: { current: number; previous: number | null; upIsGood: boolean; label: string }) {
  if (previous === null || previous === 0) return <p className="text-xs text-muted-foreground">Sem período anterior para comparar</p>
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 0.05) return <p className="text-xs text-muted-foreground">Igual {label}</p>
  const good = change > 0 === upIsGood
  return <p className="text-xs text-muted-foreground"><span className={`font-medium ${good ? 'text-success' : 'text-critical'}`}>{change > 0 ? '▲' : '▼'} {Math.abs(change).toLocaleString('pt-MZ', { maximumFractionDigits: 1 })}%</span> {label}</p>
}

/** Cartão de gráfico. Com `title` desenha o cabeçalho padrão; sem ele serve de moldura para gráficos que já trazem o seu. */
export function ChartCard({ children, className = '', title, subtitle, action }: { children: ReactNode; className?: string; title?: string; subtitle?: string; action?: ReactNode }) {
  return <article className={`${tile} p-4 sm:p-5 ${className}`}>
    {title && <header className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>}
    {children}
  </article>
}

/** Estado vazio de um cartão: diz o que falta e, quando existe, para onde ir. */
export function EmptyNote({ children, height = 160 }: { children: ReactNode; height?: number }) {
  return <div className="flex items-center justify-center rounded-md border border-dashed border-border bg-background px-4 text-center text-sm text-muted-foreground" style={{ minHeight: height }}>{children}</div>
}

// ───────────────────────── Faixa de indicadores (estilo painel financeiro) ─────────────────────────
/** Uma só moldura com células separadas por linhas finas, em vez de uma caixa por indicador. */
export function KpiStrip({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  // compact: uma só linha de 6 células, sem mini-gráficos, para o painel caber numa janela baixa.
  return <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border ${compact ? 'lg:grid-cols-6 [&_[data-spark]]:hidden [&_[data-note]]:min-h-0' : 'lg:grid-cols-3 xl:grid-cols-6'}`}>{children}</div>
}

type KpiCellProps = { label: string; value: ReactNode; unit?: string; loading?: boolean; trend?: (number | null)[]; color?: string; critical?: boolean; children?: ReactNode }

export function KpiCell({ label, value, unit, loading, trend, color = '#536B3F', critical, children }: KpiCellProps) {
  const points = (trend ?? []).filter((v): v is number => typeof v === 'number').map((v, i) => ({ i, v }))
  return <div className="flex min-w-0 flex-col bg-card px-3 pb-3 pt-3.5 sm:px-4 sm:pt-4">
    <p className="truncate text-[13px] text-muted-foreground">{label}</p>
    <p className={`mt-1.5 flex items-baseline gap-1 whitespace-nowrap text-[22px] font-semibold leading-none tracking-tight tabular-nums ${critical ? 'text-critical' : 'text-foreground'}`}>
      {value}{unit && value !== '—' && <span className="text-xs font-normal text-muted-foreground">{unit}</span>}
    </p>
    <div data-note className="mt-2 min-h-[2.25rem] text-xs leading-snug text-muted-foreground">
      {loading ? <span className="inline-block h-3 w-20 animate-pulse rounded bg-muted" aria-label="A carregar" /> : children}
    </div>
    <div data-spark className="mt-auto h-9 pt-1" aria-hidden="true">
      {!loading && points.length > 1 && <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Area type="monotone" dataKey="v" baseValue="dataMin" stroke={color} strokeWidth={1.5} fill={color} fillOpacity={0.1} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>}
    </div>
  </div>
}
