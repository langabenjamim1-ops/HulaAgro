'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, Cloud, Droplets, Fan, FlaskConical, Info, Leaf, Thermometer, WifiOff, Zap } from 'lucide-react'
import { resolveSensorThresholds } from '@/lib/environment/thresholds'
import type { WialonUnit } from '@/lib/wialon-types'
import { timeAgo } from '@/components/dashboard/dashboard-widgets'

type Mapping = {
  id: string
  facility_id: string
  facility_name?: string | null
  wialon_unit_id: number
  wialon_sensor_id: number
  sensor_name: string
  sensor_type: string
  unit_label?: string | null
  min_threshold?: number | null
  max_threshold?: number | null
  is_active: boolean
}
type LiveResponse = { ok?: boolean; error?: string; updatedAt?: string; units?: WialonUnit[]; mappings?: Mapping[] }
type Status = 'ok' | 'low' | 'high' | 'offline'
type Reading = { id: string; type: string; name: string; value: number | null; unit: string; status: Status; min: number | null; max: number | null }
type Shed = { id: string; name: string; readings: Reading[]; worst: Status; online: boolean; lastSeen: Date | null }

const POLL_MS = 60_000
const TYPE_META: Record<string, { label: string; unit: string; icon: typeof Thermometer; decimals: number; tone: string }> = {
  temperature: { label: 'Temperatura', unit: '°C', icon: Thermometer, decimals: 1, tone: '#C65353' },
  humidity: { label: 'Humidade', unit: '%', icon: Droplets, decimals: 0, tone: '#3F86C5' },
  ventilation: { label: 'Ventilação', unit: '', icon: Fan, decimals: 0, tone: '#3F86C5' },
  ammonia: { label: 'Amónia (NH₃)', unit: 'ppm', icon: FlaskConical, decimals: 1, tone: '#7A8DA0' },
  co2: { label: 'CO₂', unit: 'ppm', icon: Cloud, decimals: 0, tone: '#7A8DA0' },
  energy: { label: 'Energia', unit: '', icon: Zap, decimals: 1, tone: '#D69A36' },
}
const ORDER = ['temperature', 'humidity', 'ventilation', 'ammonia', 'co2', 'energy']
const RANK: Record<Status, number> = { ok: 0, offline: 1, low: 2, high: 2 }
const fmt = (value: number, decimals: number) => value.toLocaleString('pt-MZ', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
const isBad = (status: Status) => status === 'low' || status === 'high'

function build(units: WialonUnit[], mappings: Mapping[]): Shed[] {
  const sheds = new Map<string, Shed>()
  for (const mapping of mappings) {
    if (!mapping.is_active) continue
    const unit = units.find((u) => u.id === mapping.wialon_unit_id)
    const sensor = unit?.sensors.find((s) => s.id === mapping.wialon_sensor_id)
    const raw = sensor?.value
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : raw != null && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null
    const { min, max } = resolveSensorThresholds(mapping.sensor_type, mapping.min_threshold, mapping.max_threshold)
    const offline = value === null || unit?.connected === false
    const status: Status = offline ? 'offline' : min !== null && value < min ? 'low' : max !== null && value > max ? 'high' : 'ok'
    const meta = TYPE_META[mapping.sensor_type]
    const shed = sheds.get(mapping.facility_id) ?? { id: mapping.facility_id, name: mapping.facility_name || 'Galpão', readings: [], worst: 'ok' as Status, online: false, lastSeen: null }
    shed.readings.push({ id: mapping.id, type: mapping.sensor_type, name: mapping.sensor_name, value, unit: mapping.unit_label || meta?.unit || '', status, min, max })
    if (RANK[status] > RANK[shed.worst]) shed.worst = status
    if (status !== 'offline') shed.online = true
    // O Wialon devolve segundos; 0 significa "sem mensagem".
    if (unit && unit.lastMessageTimestamp > 0) {
      const seen = new Date(unit.lastMessageTimestamp * 1000)
      if (!shed.lastSeen || seen > shed.lastSeen) shed.lastSeen = seen
    }
    sheds.set(mapping.facility_id, shed)
  }
  for (const shed of sheds.values()) shed.readings.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
  return [...sheds.values()].sort((a, b) => RANK[b.worst] - RANK[a.worst] || a.name.localeCompare(b.name, 'pt'))
}

/** Sensores de ambiente em tempo real: lê /api/environment/wialon/live (e /sensors como reserva dos mapeamentos), por galpão. */
export default function AmbienceLivePanel() {
  const [data, setData] = useState<LiveResponse | null>(null)
  const [fallbackMappings, setFallbackMappings] = useState<Mapping[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [updated, setUpdated] = useState<Date | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async (signal?: AbortSignal) => {
    const [live, sensors] = await Promise.allSettled([
      fetch('/api/environment/wialon/live', { cache: 'no-store', signal }).then(async (response) => { if (!response.ok) throw new Error(String(response.status)); return (await response.json()) as LiveResponse }),
      fetch('/api/environment/wialon/sensors', { cache: 'no-store', signal }).then(async (response) => { if (!response.ok) throw new Error(String(response.status)); return (await response.json()) as Mapping[] }),
    ])
    if (signal?.aborted) return
    if (sensors.status === 'fulfilled' && Array.isArray(sensors.value)) setFallbackMappings(sensors.value)
    if (live.status === 'fulfilled') { setData(live.value); setFailed(false); setUpdated(live.value.updatedAt ? new Date(live.value.updatedAt) : new Date()) }
    else setFailed(true)
    setLoading(false)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    // Actualiza de minuto a minuto, e logo que o separador volta a ficar visível.
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, POLL_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  // Se /live falhar, os mapeamentos de /sensors continuam a identificar os galpões (sem leituras, ficam offline).
  const mappings = data?.mappings?.length ? data.mappings : fallbackMappings
  const sheds = useMemo(() => build(data?.ok ? data.units ?? [] : [], mappings), [data, mappings])
  const critical = sheds.filter((shed) => isBad(shed.worst)).length
  const shed = sheds.find((item) => item.id === selected) ?? sheds[0] ?? null
  const live = Boolean(data?.ok) && !failed

  let message: string | null = null
  if (loading) message = 'A ligar aos sensores…'
  else if (sheds.length === 0 && failed) message = 'Não foi possível ler os sensores agora. Nova tentativa dentro de 1 minuto.'
  else if (sheds.length === 0 && data && !data.ok) message = data.error || 'Sensores indisponíveis.'
  else if (sheds.length === 0) message = 'Ainda não há sensores associados aos galpões.'

  const visible = shed ? shed.readings.filter((reading) => reading.value !== null) : []
  const outside = visible.filter((reading) => isBad(reading.status))
  const withLimits = visible.filter((reading) => reading.min !== null || reading.max !== null)
  const lastSeen = shed?.lastSeen ? timeAgo(shed.lastSeen) : null
  const online = Boolean(shed?.online) && live

  return <article aria-label="Sensores de ambiente" className={`flex h-full min-w-0 flex-col rounded-xl border bg-white p-5 shadow-[0_1px_3px_rgba(31,59,43,0.05)] transition-[box-shadow,border-color] duration-200 hover:shadow-[0_6px_20px_rgba(31,59,43,0.08)] ${critical > 0 ? 'border-critical/40' : 'border-[#E5E8E2]'}`}>
    <header className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2.5 text-base font-semibold text-[#292F29]"><Leaf className="h-5 w-5 text-[#34472F]" aria-hidden="true" />Sensores de ambiente</h3>
        <p className={`mt-0.5 text-xs ${critical > 0 ? 'font-medium text-critical' : 'text-[#737B72]'}`}>
          {sheds.length === 0 ? 'Leituras em tempo real dos galpões' : critical > 0 ? `${critical} ${critical === 1 ? 'galpão fora' : 'galpões fora'} dos limites` : `${sheds.length} ${sheds.length === 1 ? 'galpão dentro' : 'galpões dentro'} dos limites`}
        </p>
      </div>
      {!loading && shed && <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${online ? 'bg-[#EAF0E7] text-[#34472F]' : 'bg-[#F1F3EF] text-[#737B72]'}`}>
        <span className="relative flex h-2 w-2" aria-hidden="true">{online && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />}<span className={`relative inline-flex h-2 w-2 rounded-full ${online ? 'bg-success' : 'bg-[#A3AAA0]'}`} /></span>
        {online ? 'Online' : 'Offline'}
      </span>}
    </header>

    {message ? <div className="mt-3 flex flex-1 items-center justify-center rounded-md border border-dashed border-[#E5E8E2] px-4 py-6 text-center text-sm text-[#737B72]">{message}</div> : shed && <>
      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Galpão">
        {sheds.map((item) => <button key={item.id} type="button" role="tab" aria-selected={item.id === shed.id} onClick={() => setSelected(item.id)}
          className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${item.id === shed.id ? 'border-[#34472F] bg-[#34472F] text-white' : 'border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#F1F3EF]'}`}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isBad(item.worst) ? 'bg-critical' : item.online ? 'bg-success' : 'bg-[#A3AAA0]'}`} aria-hidden="true" /><span className="truncate">{item.name}</span>
        </button>)}
      </div>

      {visible.length === 0
        ? <div className="mt-3 flex flex-1 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-[#E5E8E2] px-4 py-6 text-center text-sm text-[#737B72]"><WifiOff className="h-4 w-4" aria-hidden="true" />Sem leituras disponíveis em {shed.name}.</div>
        : <ul className="mt-3 flex-1 divide-y divide-[#EEF1EB]">
          {visible.map((reading) => {
            const meta = TYPE_META[reading.type]
            const Icon = meta?.icon ?? Info
            const hasLimits = reading.min !== null || reading.max !== null
            const limits = hasLimits ? `Limites: ${reading.min ?? '—'} a ${reading.max ?? '—'}${reading.unit ? ` ${reading.unit}` : ''}` : 'Sem limites definidos'
            const duplicate = visible.filter((other) => other.type === reading.type).length > 1
            const pill = isBad(reading.status) ? { text: reading.status === 'low' ? 'Baixo' : 'Alto', cls: 'bg-critical-tint text-critical' } : hasLimits ? { text: 'Normal', cls: 'bg-[#EAF0E7] text-[#34472F]' } : { text: 'Sem limites', cls: 'bg-[#F1F3EF] text-[#737B72]' }
            return <li key={reading.id} title={limits} className="flex items-center gap-3 rounded-md px-1 py-3 transition-colors hover:bg-[#F7F8F5]">
              <Icon className="h-[18px] w-[18px] shrink-0" style={{ color: meta?.tone ?? '#536B3F' }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-[#292F29]">{meta?.label ?? reading.name}{duplicate && <span className="text-[#737B72]"> · {reading.name}</span>}</span>
              <span className={`whitespace-nowrap text-[15px] font-semibold tabular-nums ${isBad(reading.status) ? 'text-critical' : 'text-[#292F29]'}`}>{fmt(reading.value as number, meta?.decimals ?? 1)}{reading.unit && <span className="ml-1 text-xs font-normal text-[#737B72]">{reading.unit}</span>}</span>
              <span className={`w-[4.5rem] shrink-0 rounded-md px-2 py-0.5 text-center text-[11px] font-medium ${pill.cls}`}>{pill.text}</span>
            </li>
          })}
        </ul>}

      <div className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs leading-snug ${!shed.online || !live ? 'bg-[#F1F3EF] text-[#737B72]' : outside.length > 0 ? 'bg-critical-tint text-critical' : withLimits.length > 0 ? 'bg-[#EAF0E7] text-[#34472F]' : 'bg-[#F1F3EF] text-[#737B72]'}`}>
        {!shed.online || !live ? <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : outside.length > 0 ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
        <span>{!shed.online || !live ? `Sem comunicação com os sensores de ${shed.name}.` : outside.length > 0 ? `${outside.length} ${outside.length === 1 ? 'leitura fora' : 'leituras fora'} dos limites em ${shed.name}.` : withLimits.length > 0 ? `Condições ambientais dentro dos limites definidos em ${shed.name}.` : 'Leituras recebidas. Defina limites para avaliar as condições.'}</span>
      </div>
    </>}

    <footer className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#737B72]">
      <span>{shed ? `${shed.name} · ${lastSeen ? `última mensagem ${lastSeen}` : 'sem mensagem recente'}` : ''}</span>
      <span className="flex items-center gap-3">
        {updated && <span>Consultado às {updated.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })}</span>}
        <button type="button" onClick={() => void load()} className="font-medium hover:text-[#292F29]">Actualizar</button>
        <Link href="/modules/environment" className="font-medium text-brand-ink hover:underline">Ver ambiência</Link>
      </span>
    </footer>
  </article>
}
