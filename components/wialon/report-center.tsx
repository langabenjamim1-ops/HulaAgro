'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Download, FileText, History, Loader2, Play, RefreshCw, RotateCcw, Search } from 'lucide-react'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type Template = { id: number; resourceId: number; resourceName: string; name: string; type: string }
type FleetLite = {
  updatedAt: string
  scope?: { active: boolean; unitsBefore: number; unitsAfter: number; warnings: string[] }
  units: Array<{ id: number; name: string }>
  groups: Array<{ id: number; name: string; unitIds: number[] }>
  reportTemplates: Template[]
}
type ReportTable = { name: string; headers: string[]; total: string[]; rows: string[][]; rowCount: number; truncated: boolean }
type RunResult = {
  executedAt: string
  template: { id: number; name: string; resourceName: string; type: string }
  durationMs: number
  rowsTotal: number
  tables: ReportTable[]
  historySaved: boolean
}
type HistoryRun = {
  id: string
  resource_id: number
  template_id: number
  template_name: string
  object_mode: 'units' | 'group'
  objects: Array<{ id: number; name: string }>
  period_from: string
  period_to: string
  status: 'success' | 'error'
  duration_ms: number | null
  tables_count: number | null
  rows_count: number | null
  error_message: string | null
  created_at: string
}

/** Atalhos: procuram, entre os modelos que existem na Wialon, um cujo nome corresponda. Nada é inventado. */
const PRESETS: Array<{ label: string; match: RegExp }> = [
  { label: 'Viagens', match: /viage|trip/i },
  { label: 'Quilometragem', match: /quilometr|mileage|km/i },
  { label: 'Combustível consumido', match: /consumo|combust|fuel/i },
  { label: 'Abastecimentos', match: /abastec|fill/i },
  { label: 'Drenagens', match: /drenag|dren|theft|furto/i },
  { label: 'Paragens', match: /parag|stop/i },
  { label: 'Actividade', match: /atividade|activ|resumo|summary/i },
  { label: 'Velocidade', match: /velocid|speed/i },
  { label: 'Motoristas', match: /motorist|driver/i },
  { label: 'Horas de funcionamento', match: /horas|engine hours|funcionamento/i },
  { label: 'Geocercas', match: /geoc|geofence|zona/i },
  { label: 'Alertas e ocorrências', match: /alert|ocorr|evento|event|violac|violation/i },
]

const PAGE_SIZE = 50
const dayString = (offsetDays: number) => new Date(Date.now() - offsetDays * 86400000).toISOString().slice(0, 10)
const toUnix = (date: string, end: boolean) => Math.floor(new Date(`${date}T${end ? '23:59:59' : '00:00:00'}`).getTime() / 1000)
const fileSafe = (value: string) => value.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'relatorio'
const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function download(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function tableToCsv(table: ReportTable) {
  const quote = (cell: string) => `"${cell.replaceAll('"', '""')}"`
  const lines = [table.headers.map(quote).join(';'), ...table.rows.map((row) => row.map(quote).join(';'))]
  if (table.total.some(Boolean)) lines.push(table.total.map(quote).join(';'))
  return `\ufeff${lines.join('\n')}`
}

function tableToHtml(table: ReportTable, title: string, subtitle: string) {
  const head = table.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')
  const body = table.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')
  const total = table.total.some(Boolean) ? `<tr class="total">${table.total.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>` : ''
  return `<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    body{font-family:Arial,sans-serif;font-size:11px;color:#292F29}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 12px;color:#737B72}
    table{border-collapse:collapse;width:100%}th{background:#53602E;color:#fff;text-align:left}th,td{border:1px solid #D8DECC;padding:4px 6px}
    tr.total td{font-weight:bold;background:#F1F3EB}</style></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p>
    <table><thead><tr>${head}</tr></thead><tbody>${body}${total}</tbody></table></body></html>`
}

export default function ReportCenter({ initialTab = 'run' }: { initialTab?: 'run' | 'history' }) {
  const [tab, setTab] = useState<'run' | 'history'>(initialTab)
  const [fleet, setFleet] = useState<FleetLite | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [templateSearch, setTemplateSearch] = useState('')
  const [selected, setSelected] = useState<Template | null>(null)
  const [mode, setMode] = useState<'units' | 'group'>('units')
  const [unitSearch, setUnitSearch] = useState('')
  const [unitIds, setUnitIds] = useState<number[]>([])
  const [groupId, setGroupId] = useState('')
  const [fromDate, setFromDate] = useState(() => dayString(7))
  const [toDate, setToDate] = useState(() => dayString(0))

  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const [tableIndex, setTableIndex] = useState(0)
  const [rowFilter, setRowFilter] = useState('')
  const [page, setPage] = useState(0)

  const [history, setHistory] = useState<HistoryRun[]>([])
  const [historyAvailable, setHistoryAvailable] = useState(true)
  const [historyMessage, setHistoryMessage] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)

  const loadFleet = useCallback(async (refresh = false) => {
    setLoading(true)
    try {
      if (refresh) invalidateClientData('/api/wialon/fleet')
      const data = await getClientJson<FleetLite & { ok?: boolean; error?: string }>(refresh ? '/api/wialon/fleet?refresh=1' : '/api/wialon/fleet')
      if (!data.ok) throw new Error(data.error || 'Não foi possível carregar a frota.')
      setFleet(data)
      setLoadError('')
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Falha ao carregar a frota.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const data = await getClientJson<{ ok: boolean; available?: boolean; runs?: HistoryRun[]; message?: string; error?: string }>('/api/wialon/reports/history', 0)
      if (!data.ok) throw new Error(data.error || 'Falha ao consultar o histórico.')
      setHistory(data.runs ?? [])
      setHistoryAvailable(data.available !== false)
      setHistoryMessage(data.message ?? '')
    } catch (err) {
      setHistoryMessage(err instanceof Error ? err.message : 'Falha ao consultar o histórico.')
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => { void loadFleet() }, [loadFleet])
  useEffect(() => { if (tab === 'history') void loadHistory() }, [tab, loadHistory])

  const executable = useMemo(
    () => (fleet?.reportTemplates ?? []).filter((template) => template.type === 'avl_unit' || template.type === 'avl_unit_group'),
    [fleet],
  )
  const unsupportedCount = (fleet?.reportTemplates.length ?? 0) - executable.length

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase()
    return executable.filter((template) => !q || `${template.name} ${template.resourceName}`.toLowerCase().includes(q))
  }, [executable, templateSearch])

  const presetTargets = useMemo(
    () => PRESETS.map((preset) => ({ ...preset, template: executable.find((template) => preset.match.test(template.name)) ?? null })),
    [executable],
  )

  const isGroupTemplate = selected?.type === 'avl_unit_group'
  const visibleUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase()
    return (fleet?.units ?? []).filter((unit) => !q || unit.name.toLowerCase().includes(q))
  }, [fleet, unitSearch])

  const canRun = Boolean(selected) && !running && fromDate <= toDate &&
    (isGroupTemplate || mode === 'group' ? Boolean(groupId) : unitIds.length > 0)

  async function run() {
    if (!selected) return
    setRunning(true)
    setRunError('')
    setResult(null)
    setTableIndex(0)
    setPage(0)
    setRowFilter('')
    try {
      const response = await fetch('/api/wialon/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: selected.resourceId,
          templateId: selected.id,
          mode: isGroupTemplate ? 'group' : mode,
          unitIds,
          groupId: groupId ? Number(groupId) : undefined,
          from: toUnix(fromDate, false),
          to: toUnix(toDate, true),
        }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Não foi possível executar o relatório.')
      setResult(data)
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Falha ao executar o relatório.')
    } finally {
      setRunning(false)
    }
  }

  function repeat(runItem: HistoryRun) {
    const template = executable.find((item) => item.id === runItem.template_id && item.resourceId === runItem.resource_id)
    if (!template) {
      setRunError('O modelo deste histórico já não existe na Wialon.')
      setTab('run')
      return
    }
    setSelected(template)
    if (template.type === 'avl_unit_group') {
      setGroupId(String(runItem.objects[0]?.id ?? ''))
    } else {
      setMode('units')
      setUnitIds(runItem.objects.map((object) => object.id))
    }
    setFromDate(runItem.period_from.slice(0, 10))
    setToDate(runItem.period_to.slice(0, 10))
    setRunError('')
    setTab('run')
  }

  const table = result?.tables[tableIndex]
  const filteredRows = useMemo(() => {
    if (!table) return []
    const q = rowFilter.trim().toLowerCase()
    return q ? table.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q))) : table.rows
  }, [table, rowFilter])
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const pageRows = filteredRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const subtitle = result ? `${result.template.name} · ${fromDate} a ${toDate} · executado em ${new Date(result.executedAt).toLocaleString('pt-PT')}` : ''
  const exportName = table && result ? `${fileSafe(result.template.name)}-${fileSafe(table.name)}` : 'relatorio'

  const exportPdf = () => {
    if (!table || !result) return
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(tableToHtml(table, `${result.template.name} — ${table.name}`, subtitle))
    win.document.close()
    win.focus()
    win.print()
  }

  const inputClass = 'rounded-lg border border-[#D8DECC] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-[#53602E]'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#3D4A2C]">Centro de Relatórios</h2>
          <p className="text-xs text-[#737B72]">
            Modelos e dados vêm da Wialon{fleet ? ` · lista atualizada em ${new Date(fleet.updatedAt).toLocaleString('pt-PT')}` : ''}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#D8DECC] bg-white p-0.5 text-xs font-semibold">
            {(['run', 'history'] as const).map((id) => (
              <button key={id} type="button" onClick={() => setTab(id)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${tab === id ? 'bg-[#53602E] text-white' : 'text-[#53602E]'}`}>
                {id === 'run' ? <FileText className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
                {id === 'run' ? 'Executar' : 'Histórico'}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void loadFleet(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DECC] bg-white px-3 py-2 text-xs font-semibold text-[#53602E]">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar modelos
          </button>
        </div>
      </div>

      {loadError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>}
      {fleet?.scope && !fleet.scope.active && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>O token vê várias contas Wialon e nenhum âmbito está definido: são mostradas viaturas e modelos de todas. Defina WIALON_FLEET_SCOPE_RESOURCES no servidor.</span>
        </div>
      )}

      {tab === 'history' ? (
        <div className="space-y-3">
          {!historyAvailable && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{historyMessage}</div>}
          {historyAvailable && historyMessage && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{historyMessage}</div>}
          {historyLoading ? (
            <div className="flex items-center gap-2 text-sm text-[#737B72]"><Loader2 className="h-4 w-4 animate-spin" /> A carregar histórico…</div>
          ) : history.length === 0 && historyAvailable ? (
            <div className="rounded-lg border border-dashed border-[#D8DECC] bg-[#F8F9F5] p-8 text-center text-sm text-[#737B72]">Ainda não há execuções registadas.</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E5E8E2]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F1F3EB] text-xs uppercase tracking-wide text-[#53602E]">
                  <tr>{['Data', 'Modelo', 'Objetos', 'Período', 'Estado', 'Duração', 'Linhas', ''].map((h) => <th key={h} className="px-3 py-3 font-semibold">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#E5E8E2] bg-white">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="whitespace-nowrap px-3 py-2">{new Date(item.created_at).toLocaleString('pt-PT')}</td>
                      <td className="px-3 py-2 font-semibold">{item.template_name}</td>
                      <td className="max-w-[16rem] truncate px-3 py-2" title={item.objects.map((o) => o.name).join(', ')}>
                        {item.objects.length > 2 ? `${item.objects.slice(0, 2).map((o) => o.name).join(', ')} +${item.objects.length - 2}` : item.objects.map((o) => o.name).join(', ')}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{item.period_from.slice(0, 10)} → {item.period_to.slice(0, 10)}</td>
                      <td className="px-3 py-2">
                        <span className={item.status === 'success' ? 'font-semibold text-emerald-700' : 'font-semibold text-red-600'} title={item.error_message ?? ''}>
                          {item.status === 'success' ? 'Concluído' : 'Erro'}
                        </span>
                      </td>
                      <td className="px-3 py-2">{item.duration_ms != null ? `${(item.duration_ms / 1000).toFixed(1)} s` : '—'}</td>
                      <td className="px-3 py-2">{item.rows_count ?? '—'}</td>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => repeat(item)} className="inline-flex items-center gap-1 rounded-md border border-[#D8DECC] px-2 py-1 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]">
                          <RotateCcw className="h-3 w-3" /> Repetir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-[#737B72]">O histórico guarda só metadados. Os resultados são temporários na Wialon, por isso &quot;Repetir&quot; volta a executar o relatório.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {presetTargets.map(({ label, template }) => (
              <button
                key={label}
                type="button"
                disabled={!template}
                onClick={() => template && setSelected(template)}
                title={template ? `Modelo: ${template.name} (${template.resourceName})` : 'Não existe um modelo correspondente na Wialon. Crie-o na Wialon e atualize a lista.'}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${template ? (selected?.id === template.id && selected.resourceId === template.resourceId ? 'border-[#53602E] bg-[#53602E] text-white' : 'border-[#D8DECC] bg-white text-[#53602E] hover:bg-[#F1F3EB]') : 'cursor-not-allowed border-dashed border-[#D8DECC] text-[#A9B0A5]'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section className="space-y-2 rounded-xl border border-[#E5E8E2] bg-white p-4">
              <h3 className="text-sm font-semibold text-[#292F29]">1. Modelo da Wialon</h3>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#737B72]" />
                <input value={templateSearch} onChange={(e) => setTemplateSearch(e.target.value)} placeholder="Procurar modelo ou recurso" className={`${inputClass} w-full pl-9`} />
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {loading && !fleet ? <p className="text-sm text-[#737B72]">A carregar modelos…</p> : filteredTemplates.length === 0 ? (
                  <p className="text-sm text-[#737B72]">Nenhum modelo executável encontrado.</p>
                ) : filteredTemplates.map((template) => {
                  const active = selected?.id === template.id && selected.resourceId === template.resourceId
                  return (
                    <button key={`${template.resourceId}-${template.id}`} type="button" onClick={() => setSelected(template)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${active ? 'bg-[#53602E] text-white' : 'hover:bg-[#F1F3EB]'}`}>
                      <span className="truncate font-medium">{template.name}</span>
                      <span className={`shrink-0 text-[11px] ${active ? 'text-white/80' : 'text-[#737B72]'}`}>{template.resourceName} · {template.type === 'avl_unit_group' ? 'grupo' : 'viatura'}</span>
                    </button>
                  )
                })}
              </div>
              {unsupportedCount > 0 && <p className="text-[11px] text-[#737B72]">{unsupportedCount} modelo(s) de outros tipos (ex.: motoristas, geocercas) não são executáveis aqui.</p>}
            </section>

            <section className="space-y-3 rounded-xl border border-[#E5E8E2] bg-white p-4">
              <h3 className="text-sm font-semibold text-[#292F29]">2. Viaturas e período</h3>
              {isGroupTemplate ? (
                <p className="text-xs text-[#737B72]">Este modelo corre sobre um grupo de unidades.</p>
              ) : (
                <div className="inline-flex rounded-lg border border-[#D8DECC] p-0.5 text-xs font-semibold">
                  {(['units', 'group'] as const).map((id) => (
                    <button key={id} type="button" onClick={() => setMode(id)} className={`rounded-md px-3 py-1 ${mode === id ? 'bg-[#53602E] text-white' : 'text-[#53602E]'}`}>
                      {id === 'units' ? 'Viaturas' : 'Grupo'}
                    </button>
                  ))}
                </div>
              )}
              {isGroupTemplate || mode === 'group' ? (
                <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={`${inputClass} w-full`}>
                  <option value="">Escolha um grupo…</option>
                  {(fleet?.groups ?? []).map((group) => <option key={group.id} value={group.id}>{group.name} ({group.unitIds.length})</option>)}
                </select>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input value={unitSearch} onChange={(e) => setUnitSearch(e.target.value)} placeholder="Filtrar viaturas" className={`${inputClass} min-w-0 flex-1`} />
                    <button type="button" className="text-xs font-semibold text-[#53602E]" onClick={() => setUnitIds((cur) => [...new Set([...cur, ...visibleUnits.map((u) => u.id)])].slice(0, 100))}>Selecionar visíveis</button>
                    <button type="button" className="text-xs font-semibold text-[#737B72]" onClick={() => setUnitIds([])}>Limpar</button>
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-[#E5E8E2] p-1">
                    {visibleUnits.map((unit) => (
                      <label key={unit.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-[#F1F3EB]">
                        <input type="checkbox" checked={unitIds.includes(unit.id)} onChange={(e) => setUnitIds((cur) => e.target.checked ? [...cur, unit.id] : cur.filter((id) => id !== unit.id))} />
                        <span className="truncate">{unit.name}</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#737B72]">{unitIds.length} selecionada(s) (máx. 100)</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-semibold text-[#53602E]">De<input type="date" value={fromDate} max={toDate} onChange={(e) => setFromDate(e.target.value)} className={`${inputClass} mt-1 w-full`} /></label>
                <label className="text-xs font-semibold text-[#53602E]">Até<input type="date" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} className={`${inputClass} mt-1 w-full`} /></label>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[['Hoje', 0, 0], ['Ontem', 1, 1], ['7 dias', 7, 0], ['30 dias', 30, 0]].map(([label, a, b]) => (
                  <button key={String(label)} type="button" onClick={() => { setFromDate(dayString(Number(a))); setToDate(dayString(Number(b))) }} className="rounded-md border border-[#D8DECC] px-2 py-1 font-semibold text-[#53602E] hover:bg-[#F1F3EB]">{label}</button>
                ))}
              </div>
              <button type="button" disabled={!canRun} onClick={() => void run()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#53602E] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {running ? 'A executar na Wialon…' : 'Executar relatório'}
              </button>
              <p className="text-[11px] text-[#737B72]">Intervalo máximo de 90 dias.</p>
            </section>
          </div>

          {runError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{runError}</div>}

          {result && (
            <section className="space-y-3 rounded-xl border border-[#E5E8E2] bg-white p-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[['Modelo', result.template.name], ['Tabelas', String(result.tables.length)], ['Linhas (total)', String(result.rowsTotal)], ['Duração', `${(result.durationMs / 1000).toFixed(1)} s`]].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-[#F1F3EB] px-3 py-2">
                    <div className="text-[11px] font-semibold uppercase text-[#53602E]">{label}</div>
                    <div className="truncate text-sm font-bold text-[#292F29]" title={value}>{value}</div>
                  </div>
                ))}
              </div>
              {!result.historySaved && <p className="text-[11px] text-amber-700">Execução não registada no histórico (execute a migração 20 no Supabase).</p>}

              {result.tables.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#D8DECC] bg-[#F8F9F5] p-6 text-center text-sm text-[#737B72]">A Wialon não devolveu tabelas para este período e objetos (sem dados no intervalo, ou o modelo não tem tabelas).</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {result.tables.map((item, index) => (
                        <button key={index} type="button" onClick={() => { setTableIndex(index); setPage(0); setRowFilter('') }} className={`rounded-md px-3 py-1 text-xs font-semibold ${index === tableIndex ? 'bg-[#53602E] text-white' : 'border border-[#D8DECC] text-[#53602E]'}`}>
                          {item.name} ({item.rowCount})
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => table && download(`${exportName}.csv`, 'text/csv;charset=utf-8', tableToCsv(table))} className="inline-flex items-center gap-1 rounded-md border border-[#D8DECC] px-2.5 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]"><Download className="h-3.5 w-3.5" />CSV</button>
                      <button type="button" onClick={() => table && download(`${exportName}.xls`, 'application/vnd.ms-excel', tableToHtml(table, `${result.template.name} — ${table.name}`, subtitle))} className="inline-flex items-center gap-1 rounded-md border border-[#D8DECC] px-2.5 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]"><Download className="h-3.5 w-3.5" />Excel</button>
                      <button type="button" onClick={exportPdf} className="inline-flex items-center gap-1 rounded-md border border-[#D8DECC] px-2.5 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]"><Download className="h-3.5 w-3.5" />PDF</button>
                    </div>
                  </div>
                  {table && (
                    <>
                      {table.truncated && <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">A Wialon devolveu {table.rowCount} linhas; são mostradas as primeiras {table.rows.length}. Reduza o período ou o número de viaturas.</p>}
                      <input value={rowFilter} onChange={(e) => { setRowFilter(e.target.value); setPage(0) }} placeholder="Filtrar linhas desta tabela" className={`${inputClass} w-full sm:w-72`} />
                      <div className="overflow-x-auto rounded-xl border border-[#E5E8E2]">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#F1F3EB] text-xs uppercase tracking-wide text-[#53602E]">
                            <tr>{table.headers.map((header, i) => <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold">{header}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E8E2]">
                            {pageRows.map((row, i) => <tr key={i} className="bg-white">{row.map((cell, j) => <td key={j} className="whitespace-nowrap px-3 py-2 text-[#292F29]">{cell || '—'}</td>)}</tr>)}
                            {pageRows.length === 0 && <tr><td className="px-3 py-6 text-center text-[#737B72]" colSpan={Math.max(table.headers.length, 1)}>Sem linhas.</td></tr>}
                          </tbody>
                          {table.total.some(Boolean) && (
                            <tfoot className="bg-[#F1F3EB] font-semibold">
                              <tr>{table.total.map((cell, i) => <td key={i} className="whitespace-nowrap px-3 py-2">{cell}</td>)}</tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#737B72]">
                        <span>{filteredRows.length} linha(s)</span>
                        <div className="flex items-center gap-2">
                          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-[#D8DECC] px-2 py-1 font-semibold disabled:opacity-40">Anterior</button>
                          <span>{page + 1} / {pageCount}</span>
                          <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-[#D8DECC] px-2 py-1 font-semibold disabled:opacity-40">Seguinte</button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}