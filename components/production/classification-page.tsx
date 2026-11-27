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
  CLASSIFICATION_TYPES, CRITERIA, classifyWeight, criterionById, defaultCriterion, gradesTotal, parseWeights, readCriterionId, readGrades, typeLabel,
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
const field = 'w-full rounded-lg border border-[#E3E9F5] bg-white px-3 py-2.5 text-sm text-[#3A4256]'
const label = 'space-y-1 text-sm font-medium text-[#5F5E73]'
const COLORS = ['#2FB394', '#2D62ED', '#E0A93B', '#80588D', '#D1556B', '#6B7488', '#3F7054', '#916F2A']
const hasCullLoss = (row: Row) => !!(row.classification_details && typeof row.classification_details === 'object' && (row.classification_details as { cull_loss_id?: unknown }).cull_loss_id)
const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0)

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
    return { count: filtered.length, eggs: sum('eggs'), birds: sum('birds'), last: filtered[0]?.classification_date ?? null }
  }, [filtered])

  const criterion = criterionById(form.criterion) ?? defaultCriterion(form.type)
  const optionNames = [...criterion.options.map((option) => option.name), ...extraNames]
  const formTotal = optionNames.reduce((sum, name) => sum + (Number(quantities[name]) || 0), 0)
  const selectedBatch = batches.find((batch) => batch.id === form.batch_id)

  const context = useMemo(() => {
    const producedToday = production.filter((r) => r.record_date?.slice(0, 10) === form.date).reduce((sum, r) => sum + (r.eggs_produced ?? 0), 0)
    const lastWeighing = [...production].filter((r) => r.average_weight).sort((a, b) => b.record_date.localeCompare(a.record_date))[0]
    return { producedToday, lastWeighing }
  }, [production, form.date])

  const parsedSample = useMemo(() => parseWeights(sample, form.type), [sample, form.type])

  const openCreate = useCallback((batchId?: string) => {
    const batch = batches.find((item) => item.id === batchId) ?? batches.find((item) => item.status === 'active')
    const type: ClassificationType = batch?.bird_type === 'broilers' ? 'birds' : 'eggs'
    setEditing(null); setFormError(''); setSample(''); setExtraNames([]); setQuantities({}); setRegisterCull(true)
    setForm({ batch_id: batch?.id ?? '', type, criterion: defaultCriterion(type).id, date: today(), notes: '' })
    setFormOpen(true)
  }, [batches])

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
    setExtraNames(grades.map((grade) => grade.name).filter((name) => !crit.options.some((option) => option.name === name)))
    setFormOpen(true)
  }

  function changeType(type: ClassificationType) {
    setForm((current) => ({ ...current, type, criterion: defaultCriterion(type).id }))
    setQuantities({}); setSample(''); setExtraNames([])
  }

  function changeCriterion(id: string) {
    setForm((current) => ({ ...current, criterion: id }))
    setQuantities({}); setSample(''); setExtraNames([])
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
    const grades = optionNames.map((name) => ({ name, quantity: Number(quantities[name]) || 0 })).filter((grade) => grade.quantity > 0)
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

  const kpiCard = 'rounded-xl border border-[#E3E9F5] bg-white p-5'
  const actionBtn = 'inline-flex items-center gap-1 rounded-md border border-[#E3E9F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A4256] hover:bg-[#F4F7FE]'
  const panel = 'rounded-xl border border-[#E3E9F5] bg-white shadow-sm'
  const lastWeightClass = context.lastWeighing && criterion.byWeight && form.type === 'birds' ? classifyWeight(criterion, context.lastWeighing.average_weight!) : null
  const cullQty = form.criterion === 'bird-quality' ? Number(quantities['Refugo']) || 0 : 0
  const showCull = cullQty > 0
  const eggsAbove = form.type === 'eggs' && context.producedToday > 0 && formTotal > context.producedToday

  return <div className="space-y-6 pb-8">
    <section className="flex flex-col justify-between gap-4 rounded-[20px] bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-white/10 p-3"><Activity className="h-5 w-5" /></span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D5DDEE]">Gestão integrada</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Classificação de bandos</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#E3E9F5]">Separe ovos e aves por peso, tamanho, cor ou qualidade. Escolha as opções e o sistema calcula e guarda.</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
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

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Classificações</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.count)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Ovos classificados</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.eggs)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Aves classificadas</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatNumber(kpis.birds)}</p></div>
      <div className={kpiCard}><p className="text-sm text-[#6B7488]">Última classificação</p><p className="mt-2 text-2xl font-bold text-[#3A4256]">{loading ? '…' : formatDate(kpis.last)}</p></div>
    </section>

    <section className="grid gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4 sm:grid-cols-4">
      <select aria-label="Lote" value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className={field}><option value="all">Todos os lotes</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_code}</option>)}</select>
      <select aria-label="Tipo" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={field}><option value="all">Ovos e aves</option>{CLASSIFICATION_TYPES.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</select>
      <button type="button" onClick={() => { setBatchFilter('all'); setTypeFilter('all') }} className="rounded-lg border border-[#E3E9F5] px-3 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Limpar filtros</button>
      <button type="button" onClick={() => setTablesOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E3E9F5] px-3 py-2.5 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]"><BookOpen className="h-4 w-4" />Tabelas de referência</button>
    </section>

    <section className="overflow-hidden rounded-xl border border-[#E3E9F5] bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-[#EDF1FB] px-5 py-4"><h2 className="font-bold text-[#3A4256]">Classificações registadas</h2><span className="text-sm text-[#6B7488]">{loading ? '' : `${filtered.length} de ${rows.length}`}</span></div>
      {loading ? <div className="p-8 text-center text-sm text-[#6B7488]">A carregar classificações…</div>
        : filtered.length === 0 ? <div className="p-10 text-center"><Activity className="mx-auto h-8 w-8 text-[#9AA4BA]" /><p className="mt-3 text-sm font-semibold text-[#2FB394]">{rows.length === 0 ? 'Ainda não existem classificações registadas.' : 'Nenhuma classificação corresponde aos filtros.'}</p>{rows.length === 0 && <button onClick={() => openCreate()} className="mt-3 text-sm font-semibold text-[#2FB394] underline">Registar a primeira</button>}</div>
        : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-[#F4F7FE] text-left text-xs uppercase tracking-wide text-[#6B7488]"><tr>{['Data', 'Lote', 'Critério', 'Total', 'Distribuição', 'Observações', 'Ações'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>{filtered.map((row) => {
            const rowGrades = readGrades(row.classification_details)
            const rowCriterion = criterionById(readCriterionId(row.classification_details))
            return <tr key={row.id} className="border-t border-[#EDF1FB] align-top hover:bg-[#F4F7FE]">
              <td className="px-4 py-3 text-[#5F5E73]">{formatDate(row.classification_date)}</td>
              <td className="px-4 py-3 font-semibold text-[#3A4256]">{row.batch_code ?? '—'}{row.bird_type && <p className="text-xs font-normal text-[#6B7488]">{birdTypeLabel(row.bird_type)}</p>}</td>
              <td className="px-4 py-3 text-[#5F5E73]">{typeLabel(row.classification_type)}<p className="text-xs text-[#6B7488]">{rowCriterion?.label ?? '—'}</p></td>
              <td className="px-4 py-3 font-semibold text-[#3A4256]">{formatNumber(row.total_birds)}</td>
              <td className="px-4 py-3">{rowGrades.length ? <GradeBar grades={rowGrades} /> : <span className="text-[#5F5E73]">{row.grading_results || '—'}</span>}</td>
              <td className="max-w-xs px-4 py-3 text-[#5F5E73]">{row.notes || '—'}</td>
              <td className="px-4 py-3"><div className="flex gap-1.5"><button type="button" onClick={() => openEdit(row)} className={actionBtn}><Pencil className="h-3.5 w-3.5" />Editar</button><button type="button" onClick={() => { setRemoveLoss(false); setDeleting(row) }} className={`${actionBtn} text-red-700`}><Trash2 className="h-3.5 w-3.5" />Apagar</button></div></td>
            </tr>
          })}</tbody>
        </table></div>}
    </section>

    {hasMore && <div className="flex justify-center"><button onClick={() => void load(rows.length)} disabled={loadingMore} className="rounded-lg border border-[#E3E9F5] bg-white px-5 py-2.5 text-sm font-semibold text-[#5F5E73] shadow-sm hover:bg-[#F4F7FE] disabled:opacity-60">{loadingMore ? 'A carregar…' : 'Carregar mais registos'}</button></div>}

    <Dialog open={tablesOpen} onOpenChange={setTablesOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Tabelas de referência</DialogTitle><DialogDescription>O que significa cada classe e para que serve.</DialogDescription></DialogHeader>
        <ReferenceTables />
      </DialogContent>
    </Dialog>

    <Dialog open={formOpen} onOpenChange={(open) => { if (!open && !saving) setFormOpen(false) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar classificação' : 'Nova classificação'}</DialogTitle>
          <DialogDescription>Siga os 3 passos. O sistema calcula o total e as percentagens.</DialogDescription>
        </DialogHeader>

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
            {selectedBatch && <div className="rounded-lg bg-[#F4F7FE] px-4 py-3 text-sm text-[#5F5E73]">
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
            <div className="grid gap-2 sm:grid-cols-3">
              {CRITERIA.filter((item) => item.type === form.type).map((item) => <button key={item.id} type="button" disabled={!!editing} onClick={() => changeCriterion(item.id)} aria-pressed={form.criterion === item.id} className={`rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${form.criterion === item.id ? 'border-[#2D62ED] bg-[#EEF3FE]' : 'border-[#E3E9F5] bg-white hover:bg-[#F4F7FE]'}`}><strong className="text-[#3A4256]">{item.label}</strong><span className="mt-0.5 block text-[#5F5E73]">{item.question}</span></button>)}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#3A4256]">3. Quantos há em cada classe?</h3>
            <p className="text-sm text-[#5F5E73]">{criterion.howTo}</p>
            {criterion.byWeight && <div className="space-y-2 rounded-lg border border-dashed border-[#9DB5F7] bg-[#F7F9FF] p-3">
              <label className={label}>Colar pesos da amostra ({form.type === 'eggs' ? 'em gramas, ex.: 58 61 49 66' : 'em gramas ou kg, ex.: 2100 1850 2,3'})
                <textarea className={field} rows={2} value={sample} onChange={(e) => setSample(e.target.value)} placeholder="Separe os pesos por espaço, linha ou ponto e vírgula" /></label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={applySample} disabled={!parsedSample.length} className="rounded-lg bg-[#2D62ED] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Contar por classe</button>
                <span className="text-xs text-[#6B7488]">{parsedSample.length ? `${parsedSample.length} pesos lidos` : 'Nenhum peso lido'}</span>
              </div>
            </div>}
            <div className="space-y-2">
              {optionNames.map((name) => {
                const option = criterion.options.find((item) => item.name === name)
                const quantity = Number(quantities[name]) || 0
                return <div key={name} className="flex items-center gap-3 rounded-lg border border-[#E3E9F5] p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#3A4256]">{name}{option && criterion.byWeight ? <span className="font-normal text-[#6B7488]"> · {rangeText(option)}</span> : ''}</p>
                    <p className="text-xs text-[#5F5E73]">{option?.meaning ?? 'Classe registada anteriormente.'}</p>
                  </div>
                  <input aria-label={`Quantidade ${name}`} className={`${field} w-24 shrink-0`} type="number" min={0} step={1} inputMode="numeric" placeholder="0" value={quantities[name] ?? ''} onChange={(e) => setQuantities({ ...quantities, [name]: e.target.value })} />
                  <span className="w-14 shrink-0 text-right text-xs text-[#6B7488]">{formTotal > 0 && quantity > 0 ? `${percent(quantity, formTotal).toLocaleString('pt-MZ')}%` : ''}</span>
                </div>
              })}
            </div>
            <p className="text-right text-sm text-[#5F5E73]">Total: <strong className="text-[#3A4256]">{formatNumber(formTotal)}</strong></p>
            {eggsAbove && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Atenção: classificou mais ovos ({formatNumber(formTotal)}) do que os registados na produção desse dia ({formatNumber(context.producedToday)}). Confirme os números.</p>}
            {form.type === 'birds' && selectedBatch && formTotal > (selectedBatch.alive_count ?? selectedBatch.birds_count) && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">O total é maior do que as aves vivas do lote ({formatNumber(selectedBatch.alive_count ?? selectedBatch.birds_count)}).</p>}
            {showCull && <label className="flex items-start gap-3 rounded-lg border border-[#E3E9F5] bg-[#FFF8EC] p-3 text-sm text-[#5F5E73]"><input type="checkbox" className="mt-1 h-4 w-4" checked={registerCull} onChange={(e) => setRegisterCull(e.target.checked)} /><span><strong className="text-[#3A4256]">Registar {formatNumber(cullQty)} {cullQty === 1 ? 'ave' : 'aves'} de refugo como baixa (descarte) no bando.</strong><span className="mt-0.5 block">As aves vivas do lote são atualizadas automaticamente. Se mais tarde corrigir ou apagar esta classificação, a baixa acompanha.</span></span></label>}
            <label className={label}>Observações (opcional)<textarea className={field} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          </section>
        </div>

        {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <DialogFooter>
          <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-lg border border-[#E3E9F5] px-4 py-2 text-sm font-semibold text-[#5F5E73] hover:bg-[#F4F7FE]">Cancelar</button>
          <button type="button" onClick={() => void submit()} disabled={saving} className="rounded-lg bg-[#3A4256] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'A guardar…' : editing ? 'Guardar alterações' : 'Guardar classificação'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ConfirmDialog isOpen={deleting !== null} title="Apagar classificação" message={`Apagar a classificação de ${formatDate(deleting?.classification_date)} do lote ${deleting?.batch_code ?? ''}? Esta ação não pode ser desfeita.`} confirmText="Apagar" isDangerous isLoading={removing} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)}>{deleting && hasCullLoss(deleting) ? <label className="flex items-start gap-2 text-sm text-[#5F5E73]"><input type="checkbox" className="mt-1" checked={removeLoss} onChange={(e) => setRemoveLoss(e.target.checked)} />Remover também a baixa de refugo ligada a esta classificação (devolve as aves ao lote).</label> : null}</ConfirmDialog>
  </div>
}
