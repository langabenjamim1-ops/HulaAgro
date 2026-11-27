'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Activity, BookOpen, ChevronDown, ChevronUp, Lightbulb, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { batchPhase, birdTypeLabel, formatAge, formatDate, formatNumber } from '@/lib/batches/labels'
import {
  CLASSIFICATION_TYPES, CRITERIA, classifyWeight, criterionById, defaultCriterion, gradesTotal, gradesValue, hasPrices, parseWeights, pricedQuantity, readCriterionId, readGrades, typeLabel,
  type ClassificationType, type Criterion, type Grade,
} from '@/lib/classification'

type Row = {
  id: string; batch_id: string; batch_code: string | null; bird_type: string | null
  classification_date: string; classification_type: string; total_birds: number | null
  classification_details: unknown; grading_results: string | null; notes: string | null
}
type BatchOption = { id: string; batch_code: string; bird_type: string; status: string; alive_count?: number; birds_count: number; age_days?: number | null }
type ProductionRow = { record_date: string; eggs_produced: number | null; average_weight: number | null }

const today = () => new Date().toISOString().slice(0, 10)
// `text-base` no telemóvel evita o zoom automático do iOS ao tocar num campo.
const fieldBase = 'min-w-0 rounded-lg border border-[#E3E9F5] bg-white px-3 py-2.5 text-base text-[#3A4256] sm:text-sm'
const field = `w-full ${fieldBase}`
const label = 'space-y-1 text-sm font-medium text-[#5F5E73]'
const COLORS = ['#2FB394', '#2D62ED', '#E0A93B', '#80588D', '#D1556B', '#6B7488', '#3F7054', '#916F2A']
const hasCullLoss = (row: Row) => !!(row.classification_details && typeof row.classification_details === 'object' && (row.classification_details as { cull_loss_id?: unknown }).cull_loss_id)
const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0)
const mzn = (value: number, digits = 2) => `MZN ${value.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: digits })}`
const priceText = (value: number) => String(Math.round(value * 10000) / 10000).replace('.', ',')
/** Lê um preço escrito pelo utilizador: vazio → undefined; inválido → NaN; aceita vírgula decimal. */
function parsePrice(text?: string) {
  const clean = (text ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (!clean) return undefined
  const value = Number(clean)
  return Number.isFinite(value) && value >= 0 ? value : NaN
}
/** Valor total e preço médio de uma lista de classes; null se nenhuma tiver preço. */
function moneyOf(grades: Grade[]) {
  if (!hasPrices(grades)) return null
  const value = gradesValue(grades)
  const priced = pricedQuantity(grades)
  return { value, average: priced > 0 ? value / priced : 0, partial: priced < gradesTotal(grades) }
}

async function readJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<{ error?: string }>
}

function GradeBar({ grades }: { grades: Grade[] }) {
  const total = gradesTotal(grades)
  const used = grades.filter((grade) => grade.quantity > 0)
  if (!total) return <span className="text-[#6B7488]">—</span>
  return <div className="min-w-[180px]">
    <div className="flex h-2.5 overflow-hidden rounded-full bg-[#EDF1FB]" role="img" aria-label={used.map((g) => `${g.name} ${percent(g.quantity, total)}%`).join(', ')}>
      {used.map((grade, index) => <div key={grade.name} style={{ width: `${percent(grade.quantity, total)}%`, backgroundColor: COLORS[index % COLORS.length] }} title={`${grade.name}: ${formatNumber(grade.quantity)}`} />)}
    </div>
    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[#5F5E73]">
      {used.map((grade, index) => <span key={grade.name} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />{grade.name} {percent(grade.quantity, total).toLocaleString('pt-MZ')}%</span>)}
    </p>
  </div>
}

function rangeText(option: Criterion['options'][number]) {
  if (option.min === undefined && option.max === undefined) return '—'
  const fmt = (value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('pt-MZ')} kg` : `${value} g`)
  if (option.min === undefined) return `menos de ${fmt(option.max!)}`
  if (option.max === undefined) return `${fmt(option.min)} ou mais`
  return `${fmt(option.min)} a menos de ${fmt(option.max)}`
}

function ReferenceTables() {
  const [active, setActive] = useState(CRITERIA[0]!.id)
  const criterion = criterionById(active)!
  return <div>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tabelas de referência">
      {CRITERIA.map((item) => <button key={item.id} role="tab" aria-selected={item.id === active} type="button" onClick={() => setActive(item.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${item.id === active ? 'border-[#3A4256] bg-[#3A4256] text-white' : 'border-[#E3E9F5] bg-white text-[#5F5E73] hover:bg-[#F4F7FE]'}`}>{typeLabel(item.type)} · {item.label}</button>)}
    </div>
    <p className="mt-3 text-sm text-[#5F5E73]"><strong className="text-[#3A4256]">Como fazer:</strong> {criterion.howTo}</p>
    <div className="mt-3 overflow-x-auto rounded-lg border border-[#E3E9F5]"><table className="w-full text-sm">
      <thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr><th className="px-4 py-2.5">Classe</th>{criterion.byWeight && <th className="px-4 py-2.5">Peso</th>}<th className="px-4 py-2.5">O que significa</th><th className="px-4 py-2.5">Para que serve</th></tr></thead>
      <tbody>{criterion.options.map((option) => <tr key={option.name} className="border-t border-[#EDF1FB] align-top"><td className="px-4 py-2.5 font-semibold text-[#3A4256]">{option.name}</td>{criterion.byWeight && <td className="whitespace-nowrap px-4 py-2.5 text-[#5F5E73]">{rangeText(option)}</td>}<td className="px-4 py-2.5 text-[#5F5E73]">{option.meaning}</td><td className="px-4 py-2.5 text-[#5F5E73]">{option.use}</td></tr>)}</tbody>
    </table></div>
    <p className="mt-2 text-xs text-[#6B7488]">Valores de referência comuns. Ajuste-os ao seu mercado e à linhagem das suas aves.</p>
  </div>
}

export function ClassificationPage() {
  const searchParams = useSearchParams()
  const presetBatch = searchParams.get('batch')
  const presetHandled = useRef(false)

  const [rows, setRows] = useState<Row[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [batchFilter, setBatchFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [helpOpen, setHelpOpen] = useState<boolean | null>(null)
  const [tablesOpen, setTablesOpen] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [form, setForm] = useState({ batch_id: '', type: 'eggs' as ClassificationType, criterion: 'egg-size', date: today(), notes: '' })
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [priceBy, setPriceBy] = useState<'unit' | 'tray'>('unit')
  const [perTray, setPerTray] = useState('30')
  const [prefillFrom, setPrefillFrom] = useState<string | null>(null)
  const [extraNames, setExtraNames] = useState<string[]>([])
  const [sample, setSample] = useState('')
  const [production, setProduction] = useState<ProductionRow[]>([])
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [removing, setRemoving] = useState(false)
  const [registerCull, setRegisterCull] = useState(true)
  const [removeLoss, setRemoveLoss] = useState(false)

  const load = useCallback(async (offset = 0, refresh = false) => {
    if (refresh) invalidateClientData('/api/flock-classification')
    if (offset === 0) setLoading(true); else setLoadingMore(true)
    setError('')
    try {
      const data: unknown = await getClientJson(pagedEndpoint('/api/flock-classification', offset))
      if (!Array.isArray(data)) throw new Error((data as { error?: string } | null)?.error || 'A resposta do servidor não tem o formato esperado.')
      const page = data.filter((item): item is Row => !!item && typeof item === 'object')
      setRows((current) => offset === 0 ? page : [...current, ...page])
      setHasMore(page.length === CLIENT_PAGE_SIZE)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao carregar as classificações.')
    } finally { setLoading(false); setLoadingMore(false) }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    getClientJson<unknown>(pagedEndpoint('/api/batches', 0, 100)).then((data) => { if (Array.isArray(data)) setBatches(data as BatchOption[]) }).catch(() => {})
  }, [])
  // Explicação aberta para quem ainda não tem registos; fechada para quem já usa a página.
  useEffect(() => { if (!loading && helpOpen === null) setHelpOpen(rows.length === 0) }, [loading, rows.length, helpOpen])

  // Contexto do lote escolhido: produção diária e pesagens já registadas no sistema.
  useEffect(() => {
    if (!formOpen || !form.batch_id) { setProduction([]); return }
    let active = true
    fetch(`/api/production?batch_id=${form.batch_id}&limit=100`, { cache: 'no-store' })
      .then((response) => response.json())
      .then((data: unknown) => { if (active) setProduction(Array.isArray(data) ? (data as ProductionRow[]) : []) })
      .catch(() => { if (active) setProduction([]) })
    return () => { active = false }
  }, [formOpen, form.batch_id])

  const filtered = useMemo(() => rows.filter((row) => (batchFilter === 'all' || row.batch_id === batchFilter) && (typeFilter === 'all' || row.classification_type === typeFilter)), [rows, batchFilter, typeFilter])

  const kpis = useMemo(() => {
    const sum = (type: string) => filtered.filter((row) => row.classification_type === type).reduce((total, row) => total + (row.total_birds ?? 0), 0)
    const value = filtered.reduce((total, row) => total + gradesValue(readGrades(row.classification_details)), 0)
    return { count: filtered.length, eggs: sum('eggs'), birds: sum('birds'), last: filtered[0]?.classification_date ?? null, value }
  }, [filtered])

  const criterion = criterionById(form.criterion) ?? defaultCriterion(form.type)
  const optionNames = [...criterion.options.map((option) => option.name), ...extraNames]
  const formTotal = optionNames.reduce((sum, name) => sum + (Number(quantities[name]) || 0), 0)
  const selectedBatch = batches.find((batch) => batch.id === form.batch_id)
  const perTrayNum = Math.max(1, Math.floor(Number(perTray)) || 30)
  const trayMode = form.type === 'eggs' && priceBy === 'tray'
  const unitLabel = form.type === 'eggs' ? 'ovo' : 'ave'
  // Preço de cada unidade (ovo/ave), mesmo que o utilizador escreva por favo.
  const unitPriceOf = (name: string) => {
    const value = parsePrice(prices[name])
    if (value === undefined || Number.isNaN(value)) return undefined
    return trayMode ? value / perTrayNum : value
  }
  const formValue = optionNames.reduce((sum, name) => sum + (Number(quantities[name]) || 0) * (unitPriceOf(name) ?? 0), 0)
  const pricedQty = optionNames.reduce((sum, name) => sum + (unitPriceOf(name) !== undefined ? Number(quantities[name]) || 0 : 0), 0)
  const hasAnyPrice = pricedQty > 0

  const context = useMemo(() => {
    const producedToday = production.filter((r) => r.record_date?.slice(0, 10) === form.date).reduce((sum, r) => sum + (r.eggs_produced ?? 0), 0)
    const lastWeighing = [...production].filter((r) => r.average_weight).sort((a, b) => b.record_date.localeCompare(a.record_date))[0]
    return { producedToday, lastWeighing }
  }, [production, form.date])

  const parsedSample = useMemo(() => parseWeights(sample, form.type), [sample, form.type])

  // Preços da última classificação com o mesmo critério: poupa escrever tudo de novo.
  const prefillPrices = useCallback((criterionId: string) => {
    const previous = rows.find((row) => readCriterionId(row.classification_details) === criterionId && hasPrices(readGrades(row.classification_details)))
    setPriceBy('unit')
    if (!previous) { setPrices({}); setPrefillFrom(null); return }
    const map: Record<string, string> = {}
    for (const grade of readGrades(previous.classification_details)) if (grade.price !== undefined) map[grade.name] = priceText(grade.price)
    setPrices(map); setPrefillFrom(previous.classification_date)
  }, [rows])

  const openCreate = useCallback((batchId?: string) => {
    const batch = batches.find((item) => item.id === batchId) ?? batches.find((item) => item.status === 'active')
    const type: ClassificationType = batch?.bird_type === 'broilers' ? 'birds' : 'eggs'
    const crit = defaultCriterion(type)
    setEditing(null); setFormError(''); setSample(''); setExtraNames([]); setQuantities({}); setRegisterCull(true)
    setPerTray('30'); prefillPrices(crit.id)
    setForm({ batch_id: batch?.id ?? '', type, criterion: crit.id, date: today(), notes: '' })
    setFormOpen(true)
  }, [batches, prefillPrices])

  // Ligação vinda da página de bandos: /classification?batch=ID abre o assistente já com o lote.
  useEffect(() => {
    if (presetBatch && batches.length && !presetHandled.current) {
      presetHandled.current = true
      if (batches.some((batch) => batch.id === presetBatch)) openCreate(presetBatch)
    }
  }, [presetBatch, batches, openCreate])

  function openEdit(row: Row) {
    setEditing(row); setFormError(''); setSample('')
    setRegisterCull(hasCullLoss(row))
    const type = (CLASSIFICATION_TYPES as readonly string[]).includes(row.classification_type) ? row.classification_type as ClassificationType : 'eggs'
    const saved = criterionById(readCriterionId(row.classification_details))
    const crit = saved && saved.type === type ? saved : defaultCriterion(type)
    const grades = readGrades(row.classification_details)
    setForm({ batch_id: row.batch_id, type, criterion: crit.id, date: row.classification_date?.slice(0, 10) ?? today(), notes: row.notes ?? '' })
    setQuantities(Object.fromEntries(grades.map((grade) => [grade.name, String(grade.quantity)])))
    setPrices(Object.fromEntries(grades.filter((grade) => grade.price !== undefined).map((grade) => [grade.name, priceText(grade.price!)])))
    setPriceBy('unit'); setPerTray('30'); setPrefillFrom(null)
    setExtraNames(grades.map((grade) => grade.name).filter((name) => !crit.options.some((option) => option.name === name)))
    setFormOpen(true)
  }

  function changeType(type: ClassificationType) {
    const id = defaultCriterion(type).id
    setForm((current) => ({ ...current, type, criterion: id }))
    setQuantities({}); setSample(''); setExtraNames([]); prefillPrices(id)
  }

  function changeCriterion(id: string) {
    setForm((current) => ({ ...current, criterion: id }))
    setQuantities({}); setSample(''); setExtraNames([]); prefillPrices(id)
  }

  // Ao trocar entre «por ovo» e «por favo», converte os valores já escritos para não os perder.
  function changePriceBy(next: 'unit' | 'tray') {
    if (next === priceBy) return
    const factor = next === 'tray' ? perTrayNum : 1 / perTrayNum
    setPrices((current) => Object.fromEntries(Object.entries(current).map(([name, text]) => {
      const value = parsePrice(text)
      return [name, value === undefined || Number.isNaN(value) ? text : priceText(value * factor)]
    })))
    setPriceBy(next)
  }

  function applySample() {
    const counts: Record<string, number> = {}
    for (const grams of parsedSample) {
      const name = classifyWeight(criterion, grams)
      if (name) counts[name] = (counts[name] ?? 0) + 1
    }
    setQuantities(Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, String(count)])))
    setFormError('')
  }

  async function submit() {
    setFormError('')
    if (!form.batch_id) { setFormError('Escolha o lote.'); return }
    for (const name of optionNames) {
      if ((Number(quantities[name]) || 0) > 0 && Number.isNaN(parsePrice(prices[name]))) { setFormError(`Preço inválido em «${name}». Escreva só números, por exemplo 7,50.`); return }
    }
    const grades = optionNames.map((name) => ({ name, quantity: Number(quantities[name]) || 0, price: unitPriceOf(name) })).filter((grade) => grade.quantity > 0)
      .map(({ price, ...grade }) => (price !== undefined ? { ...grade, price: Math.round(price * 10000) / 10000 } : grade))
    if (!grades.length) { setFormError('Indique a quantidade de pelo menos uma classe.'); return }
    setSaving(true)
    try {
      const response = await fetch(editing ? `/api/flock-classification/${editing.id}` : '/api/flock-classification', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing
          ? { classification_date: form.date, criterion: form.criterion, grades, notes: form.notes, register_cull: showCull && registerCull }
          : { batch_id: form.batch_id, classification_type: form.type, criterion: form.criterion, classification_date: form.date, grades, notes: form.notes, register_cull: showCull && registerCull }),
      })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível guardar a classificação.')
      invalidateClientData('/api/batches')
      setNotice((editing ? 'Classificação atualizada.' : 'Classificação registada.') + (showCull && registerCull ? ` ${formatNumber(cullQty)} aves de refugo registadas como baixa no bando.` : ''))
      setFormOpen(false)
      await load(0, true)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Falha ao guardar.')
    } finally { setSaving(false) }
  }

  async function confirmDelete() {
    if (!deleting) return
    setRemoving(true)
    try {
      const response = await fetch(`/api/flock-classification/${deleting.id}${removeLoss ? '?remove_loss=1' : ''}`, { method: 'DELETE' })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível apagar.')
      invalidateClientData('/api/batches')
      setNotice('Classificação apagada.' + (removeLoss ? ' A baixa de refugo também foi removida.' : ''))
      setDeleting(null)
      await load(0, true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao apagar.')
      setDeleting(null)
    } finally { setRemoving(false) }
  }

  const kpiCard = 'min-w-0 rounded-xl border border-[#E3E9F5] bg-white p-4 sm:p-5'
  const actionBtn = 'inline-flex items-center gap-1 rounded-md border border-[#E3E9F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A4256] hover:bg-[#F4F7FE]'
  const panel = 'rounded-xl border border-[#E3E9F5] bg-white shadow-sm'
  const rowActions = (row: Row) => <div className="flex flex-wrap gap-1.5"><button type="button" onClick={() => openEdit(row)} className={actionBtn}><Pencil className="h-3.5 w-3.5" />Editar</button><button type="button" onClick={() => { setRemoveLoss(false); setDeleting(row) }} className={`${actionBtn} text-red-700`}><Trash2 className="h-3.5 w-3.5" />Apagar</button></div>
  const lastWeightClass = context.lastWeighing && criterion.byWeight && form.type === 'birds' ? classifyWeight(criterion, context.lastWeighing.average_weight!) : null
  const cullQty = form.criterion === 'bird-quality' ? Number(quantities['Refugo']) || 0 : 0
  const showCull = cullQty > 0
  const eggsAbove = form.type === 'eggs' && context.producedToday > 0 && formTotal > context.producedToday

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 rounded-[20px] bg-primary p-5 text-white sm:flex-row sm:items-center sm:p-8">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-white/10 p-3"><Activity className="h-5 w-5" /></span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D5DDEE]">Gestão integrada</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Classificação de bandos</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#E3E9F5]">Separe ovos e aves por peso, tamanho, cor ou qualidade. Escolha as opções e o sistema calcula e guarda.</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3 [&>button]:flex-1 sm:[&>button]:flex-none [&>button]:justify-center">
        <button onClick={() => void load(0, true)} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Atualizar</button>
        <button onClick={() => openCreate()} className="inline-flex items-center gap-2 rounded-lg bg-[#CDEFE7] px-4 py-2.5 text-sm font-bold text-[#3A4256] hover:bg-white"><Plus className="h-4 w-4" />Nova classificação</button>
      </div>
    </section>

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"><span>{notice}</span><button type="button" onClick={() => setNotice('')} className="font-semibold underline">Fechar</button></div>}
    {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span>{error}</span><button type="button" onClick={() => setError('')} className="font-semibold underline">Fechar</button></div>}

    <section className={panel}>
      <button type="button" onClick={() => setHelpOpen(!helpOpen)} aria-expanded={!!helpOpen} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
        <span className="flex items-center gap-2 font-bold text-[#3A4256]"><Lightbulb className="h-4 w-4 text-[#E0A93B]" />Como funciona a classificação?</span>
        {helpOpen ? <ChevronUp className="h-4 w-4 text-[#6B7488]" /> : <ChevronDown className="h-4 w-4 text-[#6B7488]" />}
      </button>
      {helpOpen && <div className="space-y-5 border-t border-[#EDF1FB] px-5 py-5 text-sm leading-6 text-[#5F5E73]">
        <p><strong className="text-[#3A4256]">Classificar é separar em grupos.</strong> Em vez de dizer «o lote deu 1000 ovos», diz-se «600 médios, 300 grandes e 100 partidos». Assim sabe o que tem para vender, a que preço, e se algo está a correr mal.</p>
        <ol className="grid gap-3 md:grid-cols-3">
          {[
            ['1', 'Escolha o lote', 'E diga se classifica ovos (lotes de postura) ou aves (lotes de corte ou fim de ciclo).'],
            ['2', 'Escolha o critério', 'Peso/tamanho, cor da casca, ou qualidade. Cada opção traz uma explicação simples.'],
            ['3', 'Indique quantos há em cada classe', 'Ou cole os pesos de uma amostra e o sistema conta por si. Depois é só guardar.'],
          ].map(([n, title, text]) => <li key={n} className="rounded-lg bg-[#F4F7FE] p-4"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3A4256] text-xs font-bold text-white">{n}</span><p className="mt-2 font-semibold text-[#3A4256]">{title}</p><p className="mt-1">{text}</p></li>)}
        </ol>
        <div className="grid gap-4 md:grid-cols-2">
          <div><p className="font-semibold text-[#3A4256]">Para que serve</p><ul className="mt-1 list-disc space-y-1 pl-5"><li>Definir o preço e o destino de cada ovo ou ave.</li><li>Ver se as aves estão no peso certo para a idade.</li><li>Notar problemas cedo: muitos ovos partidos ou de casca mole, ou muito refugo, costumam indicar falha na alimentação, no manuseio ou na sanidade.</li><li>Comparar um lote com outro.</li></ul></div>
          <div><p className="font-semibold text-[#3A4256]">Ligação com o resto do sistema</p><ul className="mt-1 list-disc space-y-1 pl-5"><li>Cada classificação fica no <Link href="/modules/production/flocks" className="font-semibold text-[#2FB394] underline">bando</Link> escolhido.</li><li>Mostra a produção de ovos e a última pesagem registadas nos <Link href="/modules/production/layers" className="font-semibold text-[#2FB394] underline">registos do lote</Link> para conferir os números.</li><li>Aves de refugo devem também ser registadas como baixa no bando.</li></ul></div>
        </div>
        <button type="button" onClick={() => setTablesOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-[#E3E9F5] px-3 py-2 text-sm font-semibold text-[#3A4256] hover:bg-[#F4F7FE]"><BookOpen className="h-4 w-4" />Ver as tabelas de referência</button>
      </div>}
    </section>

    <section className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-5">
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Classificações</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.count)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Ovos classificados</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.eggs)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Aves classificadas</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.birds)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Valor classificado</p><p className="mt-2 break-words text-2xl font-bold text-[#3A4256]">{loading ? '…' : kpis.value > 0 ? mzn(kpis.value) : '—'}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Última classificação</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatDate(kpis.last)}</p></div>
    </section>

    <section className="grid gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <select aria-label="Lote" value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className={field}><option value="all">Todos os lotes</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_code}</option>)}</select>
      <select aria-label="Tipo" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={field}><option value="all">Ovos e aves</option>{CLASSIFICATION_TYPES.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</select>
      <button type="button" onClick={() => { setBatchFilter('all'); setTypeFilter('all') }} className="rounded-lg border border-[#E3E9F5] px-3 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Limpar filtros</button>
      <button type="button" onClick={() => setTablesOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E3E9F5] px-3 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]"><BookOpen className="h-4 w-4" />Tabelas de referência</button>
    </section>

    <section className="overflow-hidden rounded-xl border border-[#E3E9F5] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-[#EDF1FB] px-4 py-4 sm:px-5"><h2 className="font-bold text-[#3A4256]">Classificações registadas</h2><span className="shrink-0 text-sm text-[#6B7488]">{loading ? '' : `${filtered.length} de ${rows.length}`}</span></div>
      {loading ? <div className="p-8 text-center text-sm text-[#6B7488]">A carregar classificações…</div>
        : filtered.length === 0 ? <div className="p-10 text-center"><Activity className="mx-auto h-8 w-8 text-[#9AA4BA]" /><p className="mt-3 text-sm font-semibold text-[#2FB394]">{rows.length === 0 ? 'Ainda não existem classificações registadas.' : 'Nenhuma classificação corresponde aos filtros.'}</p>{rows.length === 0 && <button onClick={() => openCreate()} className="mt-3 text-sm font-semibold text-[#2FB394] underline">Registar a primeira</button>}</div>
        : <>
          {/* Telemóvel e tablet pequeno: um cartão por classificação */}
          <ul className="divide-y divide-[#EDF1FB] md:hidden">{filtered.map((row) => {
            const rowGrades = readGrades(row.classification_details)
            const rowCriterion = criterionById(readCriterionId(row.classification_details))
            const money = moneyOf(rowGrades)
            return <li key={row.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-[#3A4256]">{row.batch_code ?? '—'}{row.bird_type && <span className="ml-1.5 text-xs font-normal text-[#6B7488]">{birdTypeLabel(row.bird_type)}</span>}</p>
                  <p className="mt-0.5 text-xs text-[#6B7488]">{formatDate(row.classification_date)} · {typeLabel(row.classification_type)} · {rowCriterion?.label ?? '—'}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-[#3A4256]">{formatNumber(row.total_birds)} <span className="text-xs font-normal text-[#6B7488]">{row.classification_type === 'eggs' ? 'ovos' : 'aves'}</span></p>
                  {money && <p className="text-xs font-semibold tabular-nums text-[#1E7F66]">{mzn(money.value)}{money.partial ? ' *' : ''}</p>}
                </div>
              </div>
              {rowGrades.length ? <GradeBar grades={rowGrades} /> : <p className="text-sm text-[#5F5E73]">{row.grading_results || '—'}</p>}
              {money?.partial && <p className="text-xs text-[#6B7488]">* Há classes sem preço: o valor é parcial.</p>}
              {row.notes && <p className="break-words text-sm text-[#5F5E73]">{row.notes}</p>}
              {rowActions(row)}
            </li>
          })}</ul>

          {/* Ecrãs médios e grandes: tabela */}
          <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm">
            <thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr>{['Data', 'Lote', 'Critério', 'Total', 'Distribuição', 'Valor', 'Observações', 'Ações'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
            <tbody>{filtered.map((row) => {
              const rowGrades = readGrades(row.classification_details)
              const rowCriterion = criterionById(readCriterionId(row.classification_details))
              const money = moneyOf(rowGrades)
              return <tr key={row.id} className="border-t border-[#EDF1FB] align-top hover:bg-[#F4F7FE]">
                <td className="whitespace-nowrap px-4 py-3 text-[#5F5E73]">{formatDate(row.classification_date)}</td>
                <td className="px-4 py-3 font-semibold text-[#3A4256]">{row.batch_code ?? '—'}{row.bird_type && <p className="text-xs font-normal text-[#6B7488]">{birdTypeLabel(row.bird_type)}</p>}</td>
                <td className="px-4 py-3 text-[#5F5E73]">{typeLabel(row.classification_type)}<p className="text-xs text-[#6B7488]">{rowCriterion?.label ?? '—'}</p></td>
                <td className="px-4 py-3 font-semibold text-[#3A4256]">{formatNumber(row.total_birds)}</td>
                <td className="px-4 py-3">{rowGrades.length ? <GradeBar grades={rowGrades} /> : <span className="text-[#5F5E73]">{row.grading_results || '—'}</span>}</td>
                <td className="whitespace-nowrap px-4 py-3">{money ? <><span className="font-semibold tabular-nums text-[#1E7F66]">{mzn(money.value)}</span><p className="text-xs text-[#6B7488]">média {mzn(money.average, 4)}/{row.classification_type === 'eggs' ? 'ovo' : 'ave'}{money.partial ? ' · parcial' : ''}</p></> : <span className="text-[#9AA4BA]">—</span>}</td>
                <td className="max-w-xs break-words px-4 py-3 text-[#5F5E73]">{row.notes || '—'}</td>
                <td className="px-4 py-3">{rowActions(row)}</td>
              </tr>
            })}</tbody>
          </table></div>
        </>}
    </section>

    {hasMore && <div className="flex justify-center"><button onClick={() => void load(rows.length)} disabled={loadingMore} className="rounded-lg border border-[#E3E9F5] bg-white px-5 py-2.5 text-sm font-semibold text-[#5F5E73] shadow-sm hover:bg-[#F4F7FE] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar mais registos'}</button></div>}

    <Dialog open={tablesOpen} onOpenChange={setTablesOpen}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6">
        <DialogHeader className="pr-6"><DialogTitle>Tabelas de referência</DialogTitle><DialogDescription>O que significa cada classe e para que serve.</DialogDescription></DialogHeader>
        <ReferenceTables />
      </DialogContent>
    </Dialog>

    <Dialog open={formOpen} onOpenChange={(open) => { if (!open && !saving) setFormOpen(false) }}>
      {/* Cabeçalho e rodapé ficam fixos; só o meio rola. Em telemóvel ocupa quase todo o ecrã. */}
      <DialogContent className="flex max-h-[94dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-[#EDF1FB] px-4 py-4 pr-12 sm:px-6">
          <DialogTitle>{editing ? 'Editar classificação' : 'Nova classificação'}</DialogTitle>
          <DialogDescription>Siga os 3 passos. O sistema calcula o total, as percentagens e o valor.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#3A4256]">1. Lote e data</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={label}>Lote<select className={field} value={form.batch_id} disabled={!!editing} onChange={(e) => {
                const batch = batches.find((item) => item.id === e.target.value)
                setForm({ ...form, batch_id: e.target.value })
                if (batch && !editing) changeType(batch.bird_type === 'broilers' ? 'birds' : 'eggs')
              }}><option value="">Escolher…</option>{batches.filter((batch) => batch.status === 'active' || batch.id === form.batch_id).map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_code} · {birdTypeLabel(batch.bird_type)}</option>)}</select></label>
              <label className={label}>Data<input className={field} type="date" max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            </div>
            {selectedBatch && <div className="break-words rounded-lg bg-[#F4F7FE] px-3 py-3 text-sm text-[#5F5E73] sm:px-4">
              <p><strong className="text-[#3A4256]">{selectedBatch.batch_code}</strong> · {birdTypeLabel(selectedBatch.bird_type)} · {formatNumber(selectedBatch.alive_count ?? selectedBatch.birds_count)} aves vivas · {formatAge(selectedBatch.age_days)}{batchPhase(selectedBatch.bird_type, selectedBatch.age_days) ? ` (${batchPhase(selectedBatch.bird_type, selectedBatch.age_days)})` : ''}</p>
              {form.type === 'eggs' && <p className="mt-1">Ovos registados na produção em {formatDate(form.date)}: <strong className="text-[#3A4256]">{context.producedToday > 0 ? formatNumber(context.producedToday) : 'nenhum registo'}</strong></p>}
              {context.lastWeighing && <p className="mt-1">Última pesagem ({formatDate(context.lastWeighing.record_date)}): <strong className="text-[#3A4256]">{formatNumber(context.lastWeighing.average_weight)} g</strong> de peso médio{lastWeightClass ? <> → classe <strong className="text-[#3A4256]">{lastWeightClass}</strong></> : ''}</p>}
            </div>}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#3A4256]">2. O que quer classificar?</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {CLASSIFICATION_TYPES.map((type) => <button key={type} type="button" disabled={!!editing} onClick={() => changeType(type)} aria-pressed={form.type === type} className={`rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${form.type === type ? 'border-[#2FB394] bg-[#E3F5F0]' : 'border-[#E3E9F5] bg-white hover:bg-[#F4F7FE]'}`}><strong className="text-[#3A4256]">{typeLabel(type)}</strong><span className="mt-0.5 block text-[#5F5E73]">{type === 'eggs' ? 'Ovos recolhidos de lotes de postura.' : 'Aves vivas, de corte ou de fim de ciclo.'}</span></button>)}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CRITERIA.filter((item) => item.type === form.type).map((item) => <button key={item.id} type="button" disabled={!!editing} onClick={() => changeCriterion(item.id)} aria-pressed={form.criterion === item.id} className={`rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${form.criterion === item.id ? 'border-[#2D62ED] bg-[#EEF3FE]' : 'border-[#E3E9F5] bg-white hover:bg-[#F4F7FE]'}`}><strong className="text-[#3A4256]">{item.label}</strong><span className="mt-0.5 block text-[#5F5E73]">{item.question}</span></button>)}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#3A4256]">3. Quantos há em cada classe, e a que preço?</h3>
            <p className="text-sm text-[#5F5E73]">{criterion.howTo}</p>
            {criterion.byWeight && <div className="space-y-2 rounded-lg border border-dashed border-[#9DB5F7] bg-[#F7F9FF] p-3">
              <label className={label}>Colar pesos da amostra ({form.type === 'eggs' ? 'em gramas, ex.: 58 61 49 66' : 'em gramas ou kg, ex.: 2100 1850 2,3'})
                <textarea className={`${field} mt-1`} rows={2} value={sample} onChange={(e) => setSample(e.target.value)} placeholder="Separe os pesos por espaço, linha ou ponto e vírgula" /></label>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <button type="button" onClick={applySample} disabled={!parsedSample.length} className="rounded-lg bg-[#2D62ED] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Contar por classe</button>
                <span className="text-xs text-[#6B7488]">{parsedSample.length ? `${parsedSample.length} pesos lidos` : 'Nenhum peso lido'}</span>
              </div>
            </div>}

            <div className="space-y-2 rounded-lg border border-[#E3E9F5] bg-[#FBFCFF] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#3A4256]">Preço de venda de cada classe <span className="font-normal text-[#6B7488]">(opcional)</span></p>
                {form.type === 'eggs' && <div role="group" aria-label="Escrever o preço por" className="inline-flex rounded-full border border-[#E3E9F5] bg-white p-0.5 text-xs font-semibold">
                  {([['unit', 'Por ovo'], ['tray', 'Por favo']] as const).map(([value, text]) => <button key={value} type="button" aria-pressed={priceBy === value} onClick={() => changePriceBy(value)} className={`rounded-full px-3 py-1.5 ${priceBy === value ? 'bg-[#3A4256] text-white' : 'text-[#5F5E73] hover:bg-[#F4F7FE]'}`}>{text}</button>)}
                </div>}
              </div>
              <p className="text-xs leading-5 text-[#6B7488]">Cada classe tem o seu preço, em MZN, porque o preço não é igual para todas. {form.type === 'eggs' ? 'O sistema guarda o preço por ovo e mostra o valor de cada classe.' : 'O preço é por ave.'}</p>
              {trayMode && <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5F5E73]">Ovos por favo<input aria-label="Ovos por favo" className={`${fieldBase} w-20 py-1.5`} inputMode="numeric" value={perTray} onChange={(e) => setPerTray(e.target.value)} /></label>}
              {prefillFrom && !editing && <p className="rounded-md bg-[#E3F5F0] px-2.5 py-1.5 text-xs text-[#1E7F66]">Preços preenchidos com os da última classificação ({formatDate(prefillFrom)}). Confirme ou altere.</p>}
            </div>

            <div className="space-y-2">
              {optionNames.map((name) => {
                const option = criterion.options.find((item) => item.name === name)
                const quantity = Number(quantities[name]) || 0
                const unit = unitPriceOf(name)
                const invalidPrice = Number.isNaN(parsePrice(prices[name]))
                return <div key={name} className="rounded-lg border border-[#E3E9F5] p-3">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_8.5rem_7.5rem]">
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <p className="break-words text-sm font-semibold text-[#3A4256]">{name}{formTotal > 0 && quantity > 0 && <span className="ml-2 rounded-full bg-[#EDF1FB] px-2 py-0.5 text-xs font-semibold text-[#5F5E73]">{percent(quantity, formTotal).toLocaleString('pt-MZ')}%</span>}</p>
                      {option && criterion.byWeight && <p className="text-xs font-medium text-[#2D62ED]">{rangeText(option)}</p>}
                      <p className="mt-0.5 text-xs leading-5 text-[#5F5E73]">{option?.meaning ?? 'Classe registada anteriormente.'}</p>
                    </div>
                    <label className="block min-w-0 text-xs font-medium text-[#6B7488]">Quantidade
                      <input className={`${field} mt-1`} type="number" min={0} step={1} inputMode="numeric" placeholder="0" value={quantities[name] ?? ''} onChange={(e) => setQuantities({ ...quantities, [name]: e.target.value })} /></label>
                    <label className="block min-w-0 text-xs font-medium text-[#6B7488]">Preço / {trayMode ? 'favo' : unitLabel} (MZN)
                      <input className={`${field} mt-1 ${invalidPrice ? 'border-red-400' : ''}`} type="text" inputMode="decimal" placeholder="0,00" aria-invalid={invalidPrice} value={prices[name] ?? ''} onChange={(e) => setPrices({ ...prices, [name]: e.target.value })} /></label>
                    <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:block sm:text-right">
                      <span className="block text-xs font-medium text-[#6B7488]">Valor</span>
                      <span className="block break-words text-sm font-semibold tabular-nums text-[#3A4256] sm:mt-1 sm:py-2.5">{unit !== undefined && quantity > 0 ? mzn(quantity * unit) : '—'}</span>
                    </div>
                  </div>
                  {hasAnyPrice && quantity > 0 && unit === undefined && <p className="mt-2 text-xs text-amber-700">Sem preço: esta classe fica fora do valor total.</p>}
                </div>
              })}
            </div>

            <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-[#F4F7FE] p-3 text-sm text-[#5F5E73] sm:grid-cols-3">
              <div className="flex items-baseline justify-between gap-2 sm:block"><dt className="text-xs text-[#6B7488]">Total classificado</dt><dd className="font-bold text-[#3A4256]">{formatNumber(formTotal)} {form.type === 'eggs' ? 'ovos' : 'aves'}{trayMode && formTotal > 0 ? <span className="block text-xs font-normal text-[#6B7488]">≈ {(formTotal / perTrayNum).toLocaleString('pt-MZ', { maximumFractionDigits: 1 })} favos</span> : null}</dd></div>
              <div className="flex items-baseline justify-between gap-2 sm:block"><dt className="text-xs text-[#6B7488]">Valor total</dt><dd className="font-bold tabular-nums text-[#1E7F66]">{hasAnyPrice ? mzn(formValue) : '—'}</dd></div>
              <div className="flex items-baseline justify-between gap-2 sm:block"><dt className="text-xs text-[#6B7488]">Preço médio por {unitLabel}</dt><dd className="font-bold tabular-nums text-[#3A4256]">{hasAnyPrice ? mzn(formValue / pricedQty, 4) : '—'}</dd></div>
            </dl>
            {hasAnyPrice && pricedQty < formTotal && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{formatNumber(formTotal - pricedQty)} {unitLabel === 'ovo' ? 'ovos' : 'aves'} estão em classes sem preço, por isso o valor total é parcial.</p>}
            {eggsAbove && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Atenção: classificou mais ovos ({formatNumber(formTotal)}) do que os registados na produção desse dia ({formatNumber(context.producedToday)}). Confirme os números.</p>}
            {form.type === 'birds' && selectedBatch && formTotal > (selectedBatch.alive_count ?? selectedBatch.birds_count) && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">O total é maior do que as aves vivas do lote ({formatNumber(selectedBatch.alive_count ?? selectedBatch.birds_count)}).</p>}
            {showCull && <label className="flex items-start gap-3 rounded-lg border border-[#E3E9F5] bg-[#FFF8EC] p-3 text-sm text-[#5F5E73]"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={registerCull} onChange={(e) => setRegisterCull(e.target.checked)} /><span><strong className="text-[#3A4256]">Registar {formatNumber(cullQty)} {cullQty === 1 ? 'ave' : 'aves'} de refugo como baixa (descarte) no bando.</strong><span className="mt-0.5 block">As aves vivas do lote são atualizadas automaticamente. Se mais tarde corrigir ou apagar esta classificação, a baixa acompanha.</span></span></label>}
            <label className={label}>Observações (opcional)<textarea className={`${field} mt-1`} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          </section>
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t border-[#EDF1FB] bg-white px-4 py-3 sm:px-6">
          {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:mr-auto sm:flex-1">{formError}</p>}
          <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-lg border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Cancelar</button>
          <button type="button" onClick={() => void submit()} disabled={saving} className="rounded-lg bg-[#3A4256] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'A guardar…' : editing ? 'Guardar alterações' : 'Guardar classificação'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ConfirmDialog isOpen={deleting !== null} title="Apagar classificação" message={`Apagar a classificação de ${formatDate(deleting?.classification_date)} do lote ${deleting?.batch_code ?? ''}? Esta ação não pode ser desfeita.`} confirmText="Apagar" isDangerous isLoading={removing} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)}>{deleting && hasCullLoss(deleting) ? <label className="flex items-start gap-2 text-sm text-[#5F5E73]"><input type="checkbox" className="mt-1" checked={removeLoss} onChange={(e) => setRemoveLoss(e.target.checked)} />Remover também a baixa de refugo ligada a esta classificação (devolve as aves ao lote).</label> : null}</ConfirmDialog>
  </div>
}
