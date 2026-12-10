'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertTriangle, FileText, RefreshCw } from 'lucide-react'
import { getClientJson, invalidateClientData } from '@/lib/client-data'
import type { WialonSensor, WialonSensorKind, WialonUnit } from '@/lib/wialon-types'

export type InsightsView = 'overview' | 'fuel' | 'mileage' | 'drivers'

type Fleet = {
  updatedAt: string
  scope?: { active: boolean; unitsBefore: number; unitsAfter: number; warnings: string[] }
  units: WialonUnit[]
  groups: Array<{ id: number; name: string; unitIds: number[] }>
  drivers: Array<{ id: number }>
}

type UnitState = 'moving' | 'stopped' | 'offline' | 'no_gps' | 'no_comm'

const STALE_SECONDS = 24 * 3600
const MOVING_KMH = 3

const STATE_LABEL: Record<UnitState, string> = {
  moving: 'Em movimento',
  stopped: 'Parada',
  offline: 'Offline',
  no_gps: 'Sem dados GPS',
  no_comm: 'Sem comunicação',
}
const STATE_STYLE: Record<UnitState, string> = {
  moving: 'bg-emerald-100 text-emerald-800',
  stopped: 'bg-amber-100 text-amber-800',
  offline: 'bg-red-100 text-red-700',
  no_gps: 'bg-slate-100 text-slate-700',
  no_comm: 'bg-red-100 text-red-700',
}

function unitState(unit: WialonUnit, nowSeconds: number): UnitState {
  const last = unit.lastCommunication ?? unit.lastMessageTimestamp ?? 0
  if (!last || nowSeconds - last > STALE_SECONDS) return 'no_comm'
  if (!unit.connected) return 'offline'
  if (!unit.position) return 'no_gps'
  return unit.position.speed >= MOVING_KMH ? 'moving' : 'stopped'
}

function sensorsOf(unit: WialonUnit, kind: WialonSensorKind) {
  return unit.sensors.filter((sensor) => sensor.kind === kind)
}

/** Ignição a partir do sensor "engine operation"; null quando a unidade não tem esse sensor ou sem valor. */
function ignition(unit: WialonUnit): boolean | null {
  const sensor = sensorsOf(unit, 'engine_operation').find((item) => item.value !== null && item.value !== '')
  if (!sensor) return null
  const n = Number(sensor.value)
  return Number.isFinite(n) ? n > 0 : null
}

function sensorText(sensor: WialonSensor) {
  const text = sensor.formattedValue ?? (sensor.value !== null && sensor.value !== '' ? `${sensor.value}${sensor.unit ? ` ${sensor.unit}` : ''}` : null)
  return text ?? '—'
}

function ago(seconds: number, nowSeconds: number) {
  if (!seconds) return 'sem registo'
  const diff = Math.max(0, nowSeconds - seconds)
  if (diff < 90) return 'agora'
  if (diff < 3600) return `há ${Math.round(diff / 60)} min`
  if (diff < 86400) return `há ${Math.round(diff / 3600)} h`
  return `há ${Math.round(diff / 86400)} d`
}

function numberFrom(text: string | null) {
  if (!text) return null
  const match = text.replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)*/)
  if (!match) return null
  const raw = match[0]
  const normalized = /,\d{1,2}$/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '')
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-[#E5E8E2] bg-white p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#53602E]">{label}</div>
      <div className="mt-1 text-2xl font-bold text-[#292F29]">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-[#737B72]">{hint}</div>}
    </div>
  )
}

function Badge({ state }: { state: UnitState }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_STYLE[state]}`}>{STATE_LABEL[state]}</span>
}

const TITLES: Record<InsightsView, string> = {
  overview: 'Visão Geral da Frota',
  fuel: 'Combustível',
  mileage: 'Quilometragem',
  drivers: 'Motoristas — identificação por sensor',
}

export default function FleetInsights({ view, onOpenReports }: { view: InsightsView; onOpenReports?: () => void }) {
  const [fleet, setFleet] = useState<Fleet | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [groupId, setGroupId] = useState('')
  const [stateFilter, setStateFilter] = useState<UnitState | ''>('')
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000))

  const load = useCallback(async (refresh = false) => {
    setLoading(true)
    try {
      if (refresh) invalidateClientData('/api/wialon/fleet')
      const data = await getClientJson<Fleet & { ok?: boolean; error?: string }>(refresh ? '/api/wialon/fleet?refresh=1' : '/api/wialon/fleet')
      if (!data.ok) throw new Error(data.error || 'Não foi possível carregar a frota.')
      setFleet(data)
      setNowSeconds(Math.floor(Date.now() / 1000))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar a frota.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const rows = useMemo(() => {
    if (!fleet) return []
    const groupUnits = groupId ? new Set(fleet.groups.find((group) => String(group.id) === groupId)?.unitIds ?? []) : null
    const q = search.trim().toLowerCase()
    return fleet.units
      .filter((unit) => (!groupUnits || groupUnits.has(unit.id)) && (!q || unit.name.toLowerCase().includes(q)))
      .map((unit) => ({ unit, state: unitState(unit, nowSeconds) }))
      .filter((row) => !stateFilter || row.state === stateFilter)
  }, [fleet, groupId, search, stateFilter, nowSeconds])

  const counts = useMemo(() => {
    const result: Record<UnitState, number> = { moving: 0, stopped: 0, offline: 0, no_gps: 0, no_comm: 0 }
    for (const unit of fleet?.units ?? []) result[unitState(unit, nowSeconds)] += 1
    return result
  }, [fleet, nowSeconds])

  const ignitionOn = (fleet?.units ?? []).filter((unit) => ignition(unit) === true).length
  const ignitionKnown = (fleet?.units ?? []).filter((unit) => ignition(unit) !== null).length

  const inputClass = 'rounded-lg border border-[#D8DECC] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-[#53602E]'

  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Procurar viatura" className={`${inputClass} w-full sm:w-56`} />
      <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={inputClass}>
        <option value="">Todos os grupos</option>
        {(fleet?.groups ?? []).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
      </select>
      {view === 'overview' && (
        <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value as UnitState | '')} className={inputClass}>
          <option value="">Todos os estados</option>
          {(Object.keys(STATE_LABEL) as UnitState[]).map((state) => <option key={state} value={state}>{STATE_LABEL[state]}</option>)}
        </select>
      )}
    </div>
  )

  const reportsLink = (text: string) => onOpenReports && (
    <button type="button" onClick={onOpenReports} className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DECC] bg-white px-3 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]">
      <FileText className="h-3.5 w-3.5" /> {text}
    </button>
  )

  let body: ReactNode = null
  if (fleet) {
    if (view === 'overview') {
      const ranking = rows
        .map(({ unit }) => ({ unit, value: numberFrom(unit.mileage) }))
        .filter((item): item is { unit: WialonUnit; value: number } => item.value !== null)
        .sort((a, b) => b.value - a.value)
        .slice(0, 8)
      const maxRank = ranking[0]?.value || 1
      body = (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total de viaturas" value={fleet.units.length} />
            <Stat label="Em movimento" value={counts.moving} hint={`≥ ${MOVING_KMH} km/h`} />
            <Stat label="Paradas" value={counts.stopped} />
            <Stat label="Offline / sem comunicação" value={counts.offline + counts.no_comm} hint={`${counts.no_comm} sem mensagens há mais de 24 h`} />
            <Stat label="Sem dados GPS" value={counts.no_gps} />
            <Stat label="Ignição ligada" value={ignitionKnown ? ignitionOn : '—'} hint={ignitionKnown ? `de ${ignitionKnown} com sensor de ignição` : 'nenhuma viatura com sensor'} />
          </div>
          {ranking.length > 0 && (
            <section className="rounded-xl border border-[#E5E8E2] bg-white p-4">
              <h3 className="text-sm font-semibold text-[#292F29]">Ranking por odómetro (acumulado)</h3>
              <div className="mt-3 space-y-2">
                {ranking.map(({ unit, value }) => (
                  <div key={unit.id} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-xs">
                    <span className="truncate font-medium">{unit.name}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F1F3EB]"><div className="h-full rounded-full bg-[#53602E]" style={{ width: `${Math.max(3, (value / maxRank) * 100)}%` }} /></div>
                    <span className="text-[#737B72]">{unit.mileage}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-[#737B72]">Valor acumulado do odómetro, não a utilização no período. Para distância por dia, mês ou grupo, use o Centro de Relatórios.</p>
            </section>
          )}
          <p className="text-[11px] text-[#737B72]">
            Alertas e a evolução operacional ao longo do tempo dependem de relatórios da Wialon e ainda não são calculados aqui.
          </p>
        </>
      )
    } else {
      body = null
    }
  }

  const tableShell = (headers: string[], content: ReactNode) => (
    <div className="overflow-x-auto rounded-xl border border-[#E5E8E2]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[#F1F3EB] text-xs uppercase tracking-wide text-[#53602E]"><tr>{headers.map((header) => <th key={header} className="whitespace-nowrap px-4 py-3 font-semibold">{header}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#E5E8E2] bg-white">{content}</tbody>
      </table>
    </div>
  )
  const cellList = (sensors: WialonSensor[]) => sensors.length ? (
    <div className="space-y-0.5">{sensors.map((sensor) => <div key={sensor.id}><span className="font-semibold">{sensorText(sensor)}</span> <span className="text-[11px] text-[#737B72]">{sensor.name}</span></div>)}</div>
  ) : <span className="text-[#A9B0A5]">—</span>

  let table: ReactNode = null
  if (fleet) {
    if (view === 'overview') {
      table = tableShell(['Viatura', 'Estado', 'Ignição', 'Velocidade', 'Última comunicação', 'Odómetro', 'Horas motor'],
        rows.map(({ unit, state }) => {
          const ign = ignition(unit)
          return (
            <tr key={unit.id}>
              <td className="px-4 py-2 font-semibold">{unit.name}</td>
              <td className="px-4 py-2"><Badge state={state} /></td>
              <td className="px-4 py-2">{ign === null ? '—' : ign ? 'Ligada' : 'Desligada'}</td>
              <td className="px-4 py-2">{unit.position ? `${Math.round(unit.position.speed)} km/h` : '—'}</td>
              <td className="px-4 py-2">{ago(unit.lastCommunication ?? 0, nowSeconds)}</td>
              <td className="px-4 py-2">{unit.mileage ?? '—'}</td>
              <td className="px-4 py-2">{unit.engineHours ?? '—'}</td>
            </tr>
          )
        }))
    } else if (view === 'fuel') {
      const fuelRows = rows.filter(({ unit }) => unit.sensors.some((sensor) => sensor.kind?.startsWith('fuel_')))
      table = tableShell(['Viatura', 'Nível de combustível', 'Consumo absoluto', 'Consumo instantâneo', 'Consumo por impulsos'],
        fuelRows.map(({ unit }) => (
          <tr key={unit.id}>
            <td className="px-4 py-2 font-semibold">{unit.name}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'fuel_level'))}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'fuel_absolute'))}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'fuel_instant'))}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'fuel_impulse'))}</td>
          </tr>
        )))
    } else if (view === 'mileage') {
      const sorted = [...rows].sort((a, b) => (numberFrom(b.unit.mileage) ?? -1) - (numberFrom(a.unit.mileage) ?? -1))
      table = tableShell(['Viatura', 'Odómetro actual', 'Sensores de quilometragem', 'Horas de funcionamento'],
        sorted.map(({ unit }) => (
          <tr key={unit.id}>
            <td className="px-4 py-2 font-semibold">{unit.name}</td>
            <td className="px-4 py-2">{unit.mileage ?? '—'}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'mileage'))}</td>
            <td className="px-4 py-2">{unit.engineHours ?? '—'}</td>
          </tr>
        )))
    } else {
      const driverRows = rows.filter(({ unit }) => sensorsOf(unit, 'driver').length > 0)
      table = tableShell(['Viatura', 'Motorista identificado (sensor)', 'Última comunicação'],
        driverRows.map(({ unit }) => (
          <tr key={unit.id}>
            <td className="px-4 py-2 font-semibold">{unit.name}</td>
            <td className="px-4 py-2">{cellList(sensorsOf(unit, 'driver'))}</td>
            <td className="px-4 py-2">{ago(unit.lastCommunication ?? 0, nowSeconds)}</td>
          </tr>
        )))
    }
  }

  const notes: Record<InsightsView, string> = {
    overview: 'Estados calculados a partir da posição e da ligação reportadas pela Wialon.',
    fuel: 'Valores atuais de cada sensor, por tipo; nunca são somados entre tipos nem se confunde nível com consumo. Consumo por período, abastecimentos e drenagens vêm dos relatórios da Wialon.',
    mileage: 'Odómetro calculado pela Wialon (unit/calc_last). Distância diária, mensal ou por grupo vem dos relatórios da Wialon.',
    drivers: `Mostra o valor atual do sensor de motorista de cada viatura. A biblioteca de motoristas da Wialon tem ${fleet?.drivers.length ?? 0} registo(s); o histórico de condução e descanso vem de relatórios.`,
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#3D4A2C]">{TITLES[view]}</h2>
          <p className="text-xs text-[#737B72]">
            Dados da Wialon{fleet ? ` · atualizado em ${new Date(fleet.updatedAt).toLocaleString('pt-PT')}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {view !== 'overview' && view !== 'drivers' && reportsLink(view === 'fuel' ? 'Relatórios de combustível' : 'Relatórios de quilometragem')}
          <button type="button" onClick={() => void load(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DECC] bg-white px-3 py-2 text-xs font-semibold text-[#53602E]">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {fleet?.scope?.warnings.map((warning) => (
        <div key={warning} className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" />{warning}</div>
      ))}
      {fleet?.scope && !fleet.scope.active && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Nenhum âmbito definido: o token vê várias contas Wialon e todas as viaturas estão a ser mostradas (WIALON_FLEET_SCOPE_RESOURCES).
        </div>
      )}
      {loading && !fleet && <p className="text-sm text-[#737B72]">A carregar dados da Wialon…</p>}

      {fleet && (
        <>
          {body}
          {filters}
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#D8DECC] bg-[#F8F9F5] p-8 text-center text-sm text-[#737B72]">Nenhuma viatura corresponde aos filtros.</div>
          ) : table}
          <p className="text-[11px] text-[#737B72]">{notes[view]}</p>
        </>
      )}
    </div>
  )
}