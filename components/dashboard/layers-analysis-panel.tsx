'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, CheckCircle2, ChevronDown, Egg, Info, Lightbulb, Package, Scale, Tag, Target, TrendingDown, TrendingUp, Wallet, XCircle } from 'lucide-react'
import { CHART_COLORS } from '@/components/charts/area-dot-chart'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import type { LayersAnalysis } from '@/lib/batches/layers-economics'

type Data = LayersAnalysis & { batch: string | null; batch_options: { id: string; code: string; status: string }[]; migration_missing: boolean; prices_table_missing: boolean }
type Tone = 'good' | 'warn' | 'bad' | 'info'
type BatchRow = Data['batches'][number]

type Props = {
  from: string
  to: string
  batch: string | null
  /** Chamado depois de gravar os preços, para o resto do painel (valorização) ler os valores novos. */
  onPricesSaved?: () => void
  /** A página Produção → Poedeiras já mostra a leitura no topo: aqui evita-se repeti-la. */
  hideInsights?: boolean
}

const COLORS = { gain: '#34472D', loss: '#C65353', cost: '#637C45', brand: '#34472D', real: '#737B72' }
const CAT_COLORS = ['#34472D', '#637C45', '#A88952', '#4E6439', '#C65353', '#737B72']
const TRAY = 'Favos (embalagem)'
const TONE_STYLE: Record<Tone, { box: string; icon: string; label: string; Icon: typeof Info }> = {
  good: { box: 'bg-[#E6F2E3]', icon: 'text-[#2F6B2A]', label: '', Icon: CheckCircle2 },
  warn: { box: 'bg-[#FBF0D5]', icon: 'text-[#8A6100]', label: 'Atenção', Icon: AlertTriangle },
  bad: { box: 'bg-[#FBE5E3]', icon: 'text-[#A32B20]', label: 'Crítico', Icon: XCircle },
  info: { box: 'bg-[#F1F3EF]', icon: 'text-[#556B3A]', label: '', Icon: Lightbulb },
}

const number = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (value: number) => `MZN ${number(value, 2)}`
const moneyShort = (value: number) => (Math.abs(value) >= 1_000_000 ? `MZN ${number(value / 1_000_000, 2)} M` : money(value))
const pct = (value: number | null, digits = 1) => (value === null ? '—' : `${number(value, digits)}%`)
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' })
const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' })
const card = 'rounded-xl border border-[#E5E8E2] bg-white p-5'
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const h3 = 'font-heading text-base font-semibold text-[#292F29]'
const parseNumber = (text: string) => { const clean = text.trim().replace(',', '.'); if (!clean) return { value: null as number | null, ok: true }; const n = Number(clean); return Number.isFinite(n) && n >= 0 ? { value: n, ok: true } : { value: null, ok: false } }
const toText = (value: number | null) => (value === null ? '' : String(value).replace('.', ','))

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors ${focusRing} ${active ? 'border-transparent bg-primary text-white' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`}>{children}</button>
}

function Tile({ title, value, sub, icon, valueClass }: { title: string; value: string; sub: string; icon: React.ReactNode; iconClass?: string; valueClass?: string }) {
  return <article className={`${card} !p-4 transition-colors hover:border-[#637C45]/40`}>
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-medium uppercase leading-snug tracking-wider text-[#737B72]">{title}</p>
      <span className="shrink-0 text-[#737B72] [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
    </div>
    <p className={`mt-2 text-2xl font-semibold leading-none tracking-tight tabular-nums ${valueClass || 'text-[#292F29]'}`}>{value}</p>
    <p className="mt-2.5 border-t border-[#E5E8E2] pt-2 text-xs text-[#737B72]">{sub}</p>
  </article>
}

function batchStatus(b: BatchRow): { label: string; chip: string } {
  if (b.result !== null && b.result < 0) return { label: 'Prejuízo', chip: 'bg-[#FBF2F1] text-[#C65353]' }
  if (b.break_even_rate !== null && b.rate_7d !== null && b.rate_7d < b.break_even_rate) return { label: 'Abaixo do equilíbrio', chip: 'bg-[#FBF2F1] text-[#C65353]' }
  if (b.rate_7d !== null && b.target_rate !== null && b.target_rate - b.rate_7d >= 5) return { label: 'Abaixo do padrão', chip: 'bg-amber-50 text-amber-800' }
  if (b.result === null) return { label: 'Sem preço', chip: 'bg-[#F1F3EE] text-[#737B72]' }
  return { label: 'Em ordem', chip: 'bg-[#EDF2E8] text-[#34472D]' }
}

function whenText(w: BatchRow['when']): { text: string; cls: string } {
  if (!w) return { text: '—', cls: 'text-[#737B72]' }
  if (w.status === 'abaixo_ja') return { text: 'Já está abaixo', cls: 'font-semibold text-[#C65353]' }
  if (w.status === 'previsto') return { text: `Cerca de ${w.days} dias (${shortDate(w.date)})`, cls: `font-semibold ${w.days <= 90 ? 'text-amber-700' : 'text-[#292F29]'}` }
  if (w.status === 'nao_previsto') return { text: 'Sem queda prevista', cls: 'text-[#34472D]' }
  return { text: 'Falta curva da linhagem', cls: 'text-[#737B72]' }
}

export default function LayersAnalysisPanel({ from, to, batch, onPricesSaved, hideInsights = false }: Props) {
  const [horizon, setHorizon] = useState<7 | 14 | 30>(14)
  const [shared, setShared] = useState(false)
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ egg_price: '', eggs_per_tray: '30', tray_cost: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const url = useMemo(() => {
    const query = new URLSearchParams({ from, to, horizon: String(horizon) })
    if (batch) query.set('batch', batch)
    if (shared && !batch) query.set('shared', '1')
    return `/api/dashboard/layers-analysis?${query.toString()}`
  }, [from, to, horizon, batch, shared])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getClientJson<Data>(url)
      .then((result) => { if (!cancelled) { setData(result); setError(null) } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Falha ao carregar a análise de postura.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [url])

  const openForm = () => {
    setForm({ egg_price: toText(data?.prices.egg_price ?? null), eggs_per_tray: String(data?.prices.eggs_per_tray ?? 30), tray_cost: toText(data?.prices.tray_cost ?? null) })
    setFormError(null)
    setEditing(true)
  }
  const save = useCallback(async () => {
    const egg = parseNumber(form.egg_price), tray = parseNumber(form.tray_cost), per = parseNumber(form.eggs_per_tray)
    if (!egg.ok || !tray.ok) return setFormError('Indique apenas números iguais ou maiores que 0 (por exemplo 8,5).')
    if (per.value === null || !Number.isInteger(per.value) || per.value < 1 || per.value > 100) return setFormError('Ovos por favo: indique um número inteiro entre 1 e 100 (por exemplo 30).')
    setSaving(true); setFormError(null)
    try {
      const response = await fetch('/api/dashboard/layers-analysis', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ egg_price: egg.value, eggs_per_tray: per.value, tray_cost: tray.value }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) { setFormError(String(body?.error || 'Não foi possível guardar.')); return }
      invalidateClientData('/api/dashboard/layers-analysis')
      invalidateClientData('/api/dashboard/valuation')
      setData(await getClientJson<Data>(url, 0))
      setEditing(false)
      onPricesSaved?.()
    } catch { setFormError('Não foi possível guardar. Tente outra vez.') } finally { setSaving(false) }
  }, [form, url, onPricesSaved])

  const chartRows = useMemo(() => {
    if (!data) return []
    type Row = { date: string; day: string; Real?: number; Previsto?: number; Faixa?: [number, number] }
    const rows: Row[] = data.forecast.history.map((h) => ({ date: h.date, day: shortDate(h.date), Real: h.eggs }))
    if (data.forecast.ok) {
      if (rows.length) rows[rows.length - 1].Previsto = rows[rows.length - 1].Real
      for (const d of data.forecast.days) rows.push({ date: d.date, day: shortDate(d.date), Previsto: d.eggs, Faixa: [d.low, d.high] })
    }
    return rows
  }, [data])
  const lastReal = data?.forecast.history.length ? shortDate(data.forecast.history[data.forecast.history.length - 1].date) : null

  const noLayers = data !== null && data.batches.length === 0 && data.batch_options.length === 0
  const dim = loading && data ? 'opacity-60 transition-opacity' : ''
  const inputCls = `mt-1 w-full rounded-lg border border-[#E5E8E2] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20`
  const formEgg = parseNumber(form.egg_price), formPer = parseNumber(form.eggs_per_tray)

  return <section aria-label="Análise de postura" className="space-y-5">
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-4 py-3">
      <span className="text-xs font-semibold text-[#737B72]">Previsão para</span>
      {([7, 14, 30] as const).map((h) => <Chip key={h} active={horizon === h} onClick={() => setHorizon(h)}>{h} dias</Chip>)}
      <button type="button" role="switch" aria-checked={shared && !batch} disabled={Boolean(batch)} onClick={() => setShared((v) => !v)} title={batch ? 'Com um lote escolhido só entram os custos desse lote.' : undefined}
        className={`ml-1 inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${focusRing} ${shared && !batch ? 'border-primary/30 bg-[#EDF2E8] text-[#34472D]' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'}`}>
        Incluir custos sem lote
        <span className={`relative inline-block h-4 w-7 rounded-full transition ${shared && !batch ? 'bg-primary' : 'bg-[#D0D6CB]'}`}><span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${shared && !batch ? 'left-3.5' : 'left-0.5'}`} /></span>
      </button>
      <button type="button" onClick={() => (editing ? setEditing(false) : openForm())} className={`ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E8E2] bg-white px-3 text-xs font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8] ${focusRing}`}><Tag className="h-3.5 w-3.5" />Preços e favo</button>
      <p className="w-full text-xs text-[#737B72]" aria-live="polite">{data ? `${longDate(data.range.from)} a ${longDate(data.range.to)} (${data.range.days} dias) · ${data.totals.batches} lote(s) de poedeiras` : 'A carregar…'}</p>
    </div>

    {editing && <div className={card}>
      <h3 className={h3}>Preço do ovo e custo do favo</h3>
      <p className="mt-1 text-xs text-[#737B72]">Valores em MZN. O preço do ovo é o mesmo usado na valorização do painel. Se já registar custos de favos ou embalagem, o sistema usa esses e ignora o custo estimado.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-[#292F29]">Preço de venda de cada ovo<input inputMode="decimal" value={form.egg_price} onChange={(e) => setForm({ ...form, egg_price: e.target.value })} placeholder="0,00" className={inputCls} />
          <span className="mt-1 block text-xs font-normal text-[#737B72]">{formEgg.ok && formEgg.value !== null && formPer.value ? `Equivale a ${money(formEgg.value * formPer.value)} por favo` : 'Por ovo'}</span></label>
        <label className="block text-sm font-medium text-[#292F29]">Ovos por favo<input inputMode="numeric" value={form.eggs_per_tray} onChange={(e) => setForm({ ...form, eggs_per_tray: e.target.value })} placeholder="30" className={inputCls} />
          <span className="mt-1 block text-xs font-normal text-[#737B72]">Normalmente 30</span></label>
        <label className="block text-sm font-medium text-[#292F29]">Custo de cada favo<input inputMode="decimal" value={form.tray_cost} onChange={(e) => setForm({ ...form, tray_cost: e.target.value })} placeholder="0,00" className={inputCls} />
          <span className="mt-1 block text-xs font-normal text-[#737B72]">O favo vazio. Se o reutiliza, o custo por utilização</span></label>
      </div>
      {formError && <p role="alert" className="mt-3 rounded-lg bg-[#FBF2F1] px-3 py-2 text-sm text-[#C65353]">{formError}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={saving} onClick={save} className={`rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60 ${focusRing}`}>{saving ? 'A guardar…' : 'Guardar'}</button>
        <button type="button" disabled={saving} onClick={() => setEditing(false)} className={`rounded-lg border border-[#E5E8E2] px-4 py-2 text-sm font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8] ${focusRing}`}>Cancelar</button>
      </div>
    </div>}

    {error && <div role="alert" className="rounded-xl border border-[#EABFBC] bg-[#FBF2F1] p-4 text-sm text-[#C65353]">{error}</div>}
    {data?.migration_missing && <div className="rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] p-3 text-sm text-[#9A5B13]">Para guardar o custo do favo, execute o ficheiro <strong>17_postura_favos.sql</strong> no Supabase (SQL Editor). Até lá, o favo não entra nas contas.</div>}
    {data?.prices_table_missing && <div className="rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] p-3 text-sm text-[#9A5B13]">Falta criar a tabela de preços. Execute o ficheiro <strong>05_farm_prices.sql</strong> no Supabase (SQL Editor).</div>}
    {!data && loading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className={`${card} h-32 animate-pulse bg-[#F8F9F6]`} />)}</div>}
    {noLayers && <div className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-5 py-8 text-center"><p className="font-semibold text-[#292F29]">Ainda não há lotes de poedeiras</p><p className="mt-1 text-sm text-[#737B72]">Crie um lote de postura e registe a produção diária para ver a análise.</p></div>}

    {data && !noLayers && <div className={`space-y-5 ${dim}`}>
      {data.prices.egg_price === null && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2DDBF] bg-[#FDF6EB] px-4 py-3 text-sm text-[#9A5B13]"><span>Falta o preço do ovo: sem ele não há valor, lucro nem ponto de equilíbrio.</span><button type="button" onClick={openForm} className="font-semibold underline">Definir preços</button></div>}

      {/* Valor, custos, lucro e perdas */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile title="Valor da produção" icon={<Egg />} value={data.totals.revenue === null ? '—' : moneyShort(data.totals.revenue)} valueClass="text-[#34472D]"
          sub={`${number(data.totals.good)} ovos vendáveis · ${number(data.totals.favos)} favos de ${data.prices.eggs_per_tray}`} />
        <Tile title="Custos (com favos)" icon={<Wallet />} value={moneyShort(data.totals.costs.total)}
          sub={data.totals.costs.tray > 0 ? `Favos: ${money(data.totals.costs.tray)} (${data.tray.mode})` : data.tray.mode === 'sem_custo' ? 'Custo do favo por definir' : 'Sem custos registados'} />
        <Tile title={data.totals.result !== null && data.totals.result < 0 ? 'Prejuízo estimado' : 'Lucro estimado'} icon={<Scale />}
          value={data.totals.result === null ? '—' : moneyShort(data.totals.result)} valueClass={data.totals.result !== null && data.totals.result < 0 ? 'text-[#C65353]' : 'text-[#34472D]'}
          sub={data.totals.margin_pct !== null ? `Margem de ${pct(data.totals.margin_pct)}` : 'Precisa do preço do ovo'} />
        <Tile title="Perdas" icon={<TrendingDown />} value={data.prices.egg_price === null && data.totals.losses.birds === 0 ? '—' : moneyShort(data.totals.losses.total)} valueClass="text-[#C65353]"
          sub={`${number(data.totals.broken)} ovos partidos (${pct(data.totals.broken_pct)}) · ${number(data.totals.losses.birds_dead + data.totals.losses.birds_culled)} aves`} />
      </div>

      {data.insights.length > 0 && !hideInsights && <article className={card}>
        <h3 className={h3}>Análise do período</h3>
        <ul className="mt-3 divide-y divide-[#E5E8E2] border-t border-[#E5E8E2] text-sm">{data.insights.map((item) => { const style = TONE_STYLE[item.tone]; return <li key={item.title} className="grid gap-x-6 gap-y-1 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_5rem]"><p className="font-medium text-[#292F29]">{item.title}</p><p className="text-[#737B72]">{item.text}</p><p className={`font-medium md:text-right ${style.icon}`}>{style.label}</p></li> })}</ul>
      </article>}

      <div className="grid gap-4 xl:grid-cols-5">
        {/* Custo de cada favo */}
        <article className={`${card} xl:col-span-3`}>
          <div className="flex items-center gap-2"><Package className="h-4 w-4 text-brand-ink" /><h3 className={h3}>Quanto custa cada favo de {data.prices.eggs_per_tray} ovos</h3></div>
          {data.unit.cost_per_favo === null ? <p className="mt-3 rounded-lg bg-[#F8F9F6] px-4 py-6 text-center text-sm text-[#737B72]">Sem ovos e custos neste período para calcular.</p> : <>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div><p className="text-xs text-[#737B72]">Custa</p><p className="mt-1 text-xl font-semibold tabular-nums text-[#292F29]">{money(data.unit.cost_per_favo)}</p></div>
              <div><p className="text-xs text-[#737B72]">Vende-se a</p><p className="mt-1 text-xl font-semibold tabular-nums text-[#292F29]">{data.unit.price_per_favo === null ? '—' : money(data.unit.price_per_favo)}</p></div>
              <div><p className="text-xs text-[#737B72]">{data.unit.margin_per_favo !== null && data.unit.margin_per_favo < 0 ? 'Perde-se' : 'Sobra'}</p><p className={`mt-1 text-xl font-semibold tabular-nums ${data.unit.margin_per_favo !== null && data.unit.margin_per_favo < 0 ? 'text-[#C65353]' : 'text-[#34472D]'}`}>{data.unit.margin_per_favo === null ? '—' : money(Math.abs(data.unit.margin_per_favo))}</p></div>
            </div>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#F1F3F2]" role="img" aria-label="Divisão do custo de cada favo">
              {data.unit.per_favo.map((item, i) => <span key={item.name} title={`${item.name}: ${money(item.value)}`} style={{ width: `${(item.value / data.unit.cost_per_favo!) * 100}%`, background: CAT_COLORS[i % CAT_COLORS.length] }} />)}
            </div>
            <ul className="mt-3 space-y-1.5">{data.unit.per_favo.map((item, i) => <li key={item.name} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2 font-medium text-[#292F29]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[i % CAT_COLORS.length] }} />{item.name}{item.name === TRAY && data.tray.mode === 'estimado' && <span className="rounded-full bg-[#F8F9F6] px-2 py-0.5 text-xs font-normal text-[#737B72]">estimado</span>}</span>
              <span className="tabular-nums text-[#737B72]">{money(item.value)} · {number((item.value / data.unit.cost_per_favo!) * 100)}%</span></li>)}</ul>
            <p className="mt-3 text-xs text-[#737B72]">Equivale a {money(data.unit.cost_per_egg ?? 0)} por ovo{data.unit.price_per_egg !== null ? `, vendido a ${money(data.unit.price_per_egg)}` : ''}. Ração: {data.totals.feed.g_per_bird_day !== null ? `${number(data.totals.feed.g_per_bird_day)} g por ave por dia` : 'sem registos de ração'}{data.totals.feed.kg_per_dozen !== null ? ` · ${number(data.totals.feed.kg_per_dozen, 2)} kg por dúzia de ovos` : ''}.</p>
          </>}
        </article>

        {/* Ponto de equilíbrio */}
        <article className={`${card} xl:col-span-2`}>
          <div className="flex items-center gap-2"><Target className="h-4 w-4 text-brand-ink" /><h3 className={h3}>Ponto de equilíbrio</h3></div>
          {data.break_even.price_per_favo === null ? <p className="mt-3 rounded-lg bg-[#F8F9F6] px-4 py-6 text-center text-sm text-[#737B72]">Sem dados neste período.</p> : <>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#737B72]">Preço mínimo do favo</dt><dd className="font-bold tabular-nums">{money(data.break_even.price_per_favo)}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#737B72]">Preço mínimo do ovo</dt><dd className="font-bold tabular-nums">{money(data.break_even.price_per_egg ?? 0)}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#737B72]">Postura mínima</dt><dd className="font-bold tabular-nums">{data.break_even.rate === null ? '—' : pct(data.break_even.rate)}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#737B72]">Postura atual</dt><dd className="font-bold tabular-nums">{pct(data.break_even.rate_actual)}</dd></div>
            </dl>
            {data.break_even.rate !== null && data.break_even.rate_actual !== null && <div className="mt-4">
              <div className="relative h-3 rounded-full bg-[#F1F3F2]" role="img" aria-label={`Postura atual ${data.break_even.rate_actual}% e mínima ${data.break_even.rate}%`}>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, data.break_even.rate_actual)}%`, background: data.break_even.slack_pts !== null && data.break_even.slack_pts < 0 ? COLORS.loss : COLORS.gain }} />
                <span className="absolute -top-1 h-5 w-0.5 bg-[#34472D]" style={{ left: `${Math.min(100, data.break_even.rate)}%` }} title="Postura mínima" />
              </div>
              <p className="mt-2 text-xs text-[#737B72]">{data.break_even.slack_pts !== null && data.break_even.slack_pts >= 0 ? `Folga de ${number(data.break_even.slack_pts, 1)} pontos acima do mínimo (traço preto).` : `Faltam ${number(Math.abs(data.break_even.slack_pts ?? 0), 1)} pontos para chegar ao mínimo (traço preto).`}</p>
            </div>}
            <p className="mt-3 text-xs text-[#737B72]">Abaixo destes valores a produção deixa de pagar os seus custos.</p>
          </>}
        </article>
      </div>

      {/* Previsão de colheita */}
      <article className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#637C45]" /><h3 className={h3}>Previsão de colheita de ovos · próximos {data.forecast.horizon} dias</h3>
          {data.forecast.ok && data.forecast.confidence && <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${data.forecast.confidence === 'alta' ? 'bg-[#EDF2E8] text-[#34472D]' : data.forecast.confidence === 'media' ? 'bg-amber-50 text-amber-800' : 'bg-[#FBF2F1] text-[#C65353]'}`}>Confiança {data.forecast.confidence === 'media' ? 'média' : data.forecast.confidence}</span>}
        </div>
        {!data.forecast.ok ? <p className="mt-3 rounded-lg bg-[#F8F9F6] px-4 py-6 text-center text-sm text-[#737B72]">{data.forecast.reason}</p> : <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            {([
              ['Ovos previstos', number(data.forecast.eggs.total), `Provável entre ${number(data.forecast.eggs.low)} e ${number(data.forecast.eggs.high)}`],
              ['Favos a preparar', number(data.forecast.favos_needed), `${number(data.forecast.good_eggs)} ovos vendáveis`],
              ['Receita prevista', data.forecast.revenue === null ? '—' : moneyShort(data.forecast.revenue), data.prices.egg_price === null ? 'Falta o preço do ovo' : 'Ao preço do ovo atual'],
              ['Custo previsto', data.forecast.costs === null ? '—' : moneyShort(data.forecast.costs.total), data.forecast.costs ? `Favos: ${money(data.forecast.costs.tray)}` : 'Sem custos para estimar'],
              ['Resultado previsto', data.forecast.result === null ? '—' : moneyShort(data.forecast.result), 'Receita − custos'],
              ['Ração necessária', data.forecast.feed_kg === null ? '—' : `${number(data.forecast.feed_kg)} kg`, 'Ao consumo médio atual'],
            ] as [string, string, string][]).map(([label, value, sub]) => <div key={label} className="rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] p-3"><p className="text-xs font-medium text-[#737B72]">{label}</p><p className={`mt-1 text-lg font-semibold tabular-nums ${label === 'Resultado previsto' && data.forecast.result !== null && data.forecast.result < 0 ? 'text-[#C65353]' : 'text-[#292F29]'}`}>{value}</p><p className="mt-0.5 text-xs text-[#737B72]">{sub}</p></div>)}
          </div>
          <div className="mt-4" style={{ height: 280 }} role="img" aria-label="Ovos por dia: registados e previstos">
            <ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={{ stroke: '#D0D6CB' }} minTickGap={16} />
              <YAxis width={48} tick={{ fontSize: 11, fill: CHART_COLORS.tick }} tickLine={false} axisLine={false} />
              {lastReal && <ReferenceLine x={lastReal} stroke="#929A90" strokeDasharray="4 4" label={{ value: 'Último registo', position: 'insideTopLeft', fontSize: 10, fill: '#737B72' }} />}
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E5E8E2', fontSize: 12 }} formatter={(value, name) => [Array.isArray(value) ? `${number(Number(value[0]))} a ${number(Number(value[1]))}` : number(Number(value)), String(name === 'Faixa' ? 'Faixa provável' : name)]} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="Faixa" name="Faixa provável" stroke="none" fill={COLORS.brand} fillOpacity={0.14} isAnimationActive={false} />
              <Bar dataKey="Real" name="Registado" fill={COLORS.real} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
              <Line type="monotone" dataKey="Previsto" name="Previsto" stroke={COLORS.brand} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </ComposedChart></ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-[#737B72]">
            {data.forecast.method === 'curva' ? 'Parte da postura dos últimos 7 dias e segue a curva da linhagem; desconta a mortalidade recente.'
              : data.forecast.method === 'misto' ? 'Alguns lotes seguem a curva da linhagem; os outros mantêm a postura recente.'
              : 'Mantém a postura dos últimos 7 dias (falta data de nascimento ou curva da linhagem) e desconta a mortalidade recente.'}
            {' '}A faixa mostra a variação normal dos últimos dias. É uma estimativa, não uma garantia.
            {data.forecast.curve_ended ? ' Em parte do período a curva da linhagem já acabou: usa-se o último valor dela.' : ''}
          </p>
        </>}
      </article>

      {/* Lotes */}
      <article className={card}>
        <h3 className={h3}>Lote a lote</h3>
        <p className="mt-1 text-xs text-[#737B72]">Do pior para o melhor resultado. Compare a postura com o padrão da linhagem e com o mínimo para não perder dinheiro.</p>
        {data.batches.length === 0 ? <p className="mt-3 rounded-lg bg-[#F8F9F6] px-4 py-6 text-center text-sm text-[#737B72]">Sem registos neste período.</p> : <div className="mt-3 overflow-x-auto rounded-lg border border-[#E5E8E2]"><table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60"><tr className="text-left text-xs font-semibold text-[#737B72]"><th className="px-3 py-2.5">Lote</th><th className="px-3 py-2.5 text-right">Aves</th><th className="px-3 py-2.5 text-right">Postura 7 dias</th><th className="px-3 py-2.5 text-right">Padrão</th><th className="px-3 py-2.5 text-right">Mínimo</th><th className="px-3 py-2.5 text-right">Partidos</th><th className="px-3 py-2.5 text-right">Custo por ovo</th><th className="px-3 py-2.5 text-right">Resultado</th><th className="px-3 py-2.5 pl-4">Deixa de compensar</th><th className="px-3 py-2.5">Estado</th></tr></thead>
          <tbody className="divide-y divide-[#E5E8E2]">{data.batches.map((b) => { const st = batchStatus(b), w = whenText(b.when); return <tr key={b.id} className="transition-colors hover:bg-[#F8F9F6]">
            <td className="px-3 py-2.5 font-medium text-[#292F29]">{b.code}{b.age_days !== null && <span className="ml-1.5 text-xs font-normal text-[#737B72]">{number(b.age_days / 7)} sem.</span>}{b.status !== 'active' && <span className="ml-1.5 text-xs font-normal text-[#737B72]">(terminado)</span>}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#292F29]">{number(b.alive)}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#292F29]">{pct(b.rate_7d ?? b.rate)}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#737B72]">{pct(b.target_rate)}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#737B72]">{pct(b.break_even_rate)}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#737B72]">{pct(b.broken_pct)}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-[#292F29]">{b.cost_per_egg === null ? '—' : money(b.cost_per_egg)}</td>
            <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${b.result === null ? 'text-[#737B72]' : b.result < 0 ? 'text-[#C65353]' : 'text-[#34472D]'}`}>{b.result === null ? '—' : money(b.result)}</td>
            <td className={`px-3 py-2.5 pl-4 ${w.cls}`}>{w.text}</td>
            <td className="px-3 py-2.5"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${st.chip}`}>{st.label}</span></td></tr> })}</tbody>
        </table></div>}
      </article>

      {data.sensitivity.length > 0 && <article className={card}>
        <h3 className={h3}>E se…?</h3>
        <p className="mt-1 text-xs text-[#737B72]">Quanto muda o resultado do período se um só fator mudar e tudo o resto ficar igual (resultado atual: {data.totals.result === null ? '—' : money(data.totals.result)}).</p>
        <ul className="mt-3 divide-y divide-[#E5E8E2]">{data.sensitivity.map((s) => <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><span className="font-medium text-[#292F29]">{s.label}</span><span className="flex items-center gap-3 tabular-nums"><span className={`font-semibold ${s.delta >= 0 ? 'text-[#34472D]' : 'text-[#C65353]'}`}>{s.delta >= 0 ? '+' : '−'}{money(Math.abs(s.delta))}</span><span className="w-40 text-right text-[#737B72]">dá {money(s.result)}</span></span></li>)}</ul>
      </article>}

      {data.warnings.length > 0 && <section className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-4 text-sm">
        <h3 className="font-semibold text-[#292F29]">Dados por completar ({data.warnings.length})</h3>
        <ul className="mt-3 divide-y divide-[#E5E8E2] border-t border-[#E5E8E2] text-[#737B72]">{data.warnings.map((w) => <li key={w} className="py-2.5">{w}</li>)}</ul>
      </section>}

      <details className="group rounded-xl border border-[#E5E8E2] bg-white px-5 py-4 text-sm text-[#292F29]">
        <summary className={`flex cursor-pointer list-none items-center gap-2 rounded font-semibold ${focusRing}`}>Notas de cálculo<ChevronDown className="ml-auto h-4 w-4 transition group-open:rotate-180" /></summary>
        <dl className="mt-3 divide-y divide-[#E5E8E2] border-t border-[#E5E8E2] text-[#737B72]">
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Valor da produção</dt><dd>Ovos recolhidos menos partidos, vezes o preço do ovo. É o mesmo cálculo da valorização do painel.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Custos</dt><dd>Custos registados nos lotes de poedeiras no período (e os sem lote, se ativar a opção), mais os favos.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Favos</dt><dd>Se houver custos de favos ou embalagem registados no período, usam-se esses. Senão estima-se: ovos vendáveis ÷ ovos por favo × custo do favo.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Lucro ou prejuízo</dt><dd>Valor da produção − custos. As perdas (ovos partidos e aves mortas) já ficam fora do valor, por isso não se subtraem outra vez.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Custo de cada favo</dt><dd>Custos totais ÷ ovos vendáveis × ovos por favo.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Ponto de equilíbrio</dt><dd>O preço mínimo é o custo por ovo vendável. A postura mínima é a que faz os ovos pagarem o custo diário das aves vivas, ao preço atual e com a percentagem de partidos do período.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Previsão</dt><dd>Postura dos últimos 7 dias com registo (precisa de pelo menos 5 dias, o último com menos de 7 dias), ajustada pela curva da linhagem quando existe, vezes as aves vivas menos a mortalidade média dos últimos 30 dias. A receita e o custo previstos usam o preço atual e o custo por ave e por dia do período escolhido.</dd></div>
          <div className="grid gap-x-6 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)]"><dt className="font-medium text-[#292F29]">Deixa de compensar</dt><dd>Quando a postura prevista pela curva da linhagem desce abaixo da postura mínima do lote. Só aparece com data de nascimento e curva preenchidas.</dd></div>
        </dl>
      </details>
    </div>}
  </section>
}