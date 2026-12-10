'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Gauge, MapPin, RefreshCw, Satellite, Wifi, WifiOff } from 'lucide-react'
import type { WialonUnit } from '@/lib/wialon-types'
import { Figures } from '@/components/dashboard/operations-tab'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

const WialonMap = dynamic(() => import('./wialon-map'), { ssr: false })

export default function WialonMapPanel({ endpoint = '/api/wialon/units', summary = false }: { endpoint?: string; summary?: boolean }) {
  const [units, setUnits] = useState<WialonUnit[]>([])
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)

  const loadUnits = useCallback(async (refresh = false) => {
    try {
      setLoading(true)
      if (refresh) invalidateClientData(endpoint)
      const url = refresh && endpoint.includes('full=1') ? `${endpoint}&refresh=1` : endpoint
      const data = await getClientJson<{ ok: boolean; error?: string; units?: WialonUnit[]; updatedAt?: string }>(url)

      if (!data.ok) {
        throw new Error(data.error || 'Não foi possível consultar as unidades da frota')
      }

      setUnits(Array.isArray(data.units) ? data.units : [])
      setLastUpdate(data.updatedAt ? new Date(data.updatedAt) : new Date())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar unidades da frota')
    } finally {
      setLoading(false)
    }
  }, [endpoint])

  useEffect(() => {
    loadUnits()
    const interval = window.setInterval(loadUnits, 15000)
    return () => window.clearInterval(interval)
  }, [loadUnits])

  const online = useMemo(() => units.filter((unit) => unit.connected).length, [units])
  const sensorCount = useMemo(
    () => units.reduce((total, unit) => total + unit.sensors.length, 0),
    [units]
  )

  const ready = !error && lastUpdate !== null
  const count = (value: number) => (ready ? String(value) : '—')
  const moving = units.filter((unit) => unit.connected && (unit.position?.speed ?? 0) > 0).length

  return (
    <div className="space-y-3">
    {summary && <Figures items={[
      { label: 'Viaturas', value: count(units.length), note: 'Unidades na conta Wialon' },
      { label: 'Online', value: count(online), note: 'Com ligação activa' },
      { label: 'Offline', value: count(units.length - online), note: 'Sem ligação' },
      { label: 'Em movimento', value: count(moving), note: 'Online com velocidade acima de 0' },
    ]} />}
    <section id="fleet-map" className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-card">
      <div className="flex flex-col gap-3 border-b border-[#E5E8E2] px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#737B72]" />
            <h3 className="font-sans text-sm font-bold text-[#292F29]">
              Mapa e dispositivos da frota
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#737B72]">
            Localização, estado de ligação e telemetria das viaturas em tempo real
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-[#F1F3EB] px-2.5 py-1 text-xs font-semibold text-[#53602E]">
            <Wifi className="h-3.5 w-3.5" />
            {online}/{units.length} online
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-[#F1F3EB] px-2.5 py-1 text-xs font-semibold text-[#53602E]">
            <Activity className="h-3.5 w-3.5" />
            {sensorCount} sensores
          </div>
          <button
            onClick={() => void loadUnits(true)}
            disabled={loading}
            className="rounded-lg border border-[#E5E8E2] p-2 text-[#53602E] transition hover:bg-[#F1F3EB] disabled:opacity-50"
            title="Atualizar Wialon"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex min-h-[380px] items-center justify-center p-6">
          <div className="max-w-lg text-center">
            <WifiOff className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <h4 className="font-semibold text-[#292F29]">Conta da frota não ligada</h4>
            <p className="mt-2 text-xs leading-5 text-[#737B72]">{error}</p>
            <p className="mt-3 rounded-lg bg-[#F1F3EB] p-3 text-left text-xs text-[#53602E]">
              Configure o token da conta de frota (separado da conta de ambiência) no botão <b>Conta da frota</b> acima.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid min-h-[440px] grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="max-h-[440px] overflow-y-auto border-b border-[#E5E8E2] bg-[#F8F9F5] lg:border-b-0 lg:border-r">
            <div className="border-b border-[#E5E8E2] px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#292F29]">
                  Dispositivos
                </span>
                <span className="text-xs text-[#737B72]">{units.length} unidades</span>
              </div>
            </div>

            {units.length === 0 && !loading ? (
              <div className="p-6 text-center text-xs text-[#737B72]">
                Nenhuma unidade disponível no Wialon.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E8E2]">
                {units.map((unit) => {
                  const selected = unit.id === selectedUnitId
                  return (
                    <button
                      key={unit.id}
                      onClick={() => setSelectedUnitId(unit.id)}
                      className={`w-full px-4 py-3 text-left transition ${
                        selected ? 'bg-[#F1F3EB]' : 'hover:bg-[#F8F9F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                unit.connected ? 'bg-lime-600' : 'bg-red-500'
                              }`}
                            />
                            <span className="truncate text-xs font-bold text-[#292F29]">
                              {unit.name}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-3 text-xs text-[#737B72]">
                            <span className="inline-flex items-center gap-1">
                              <Gauge className="h-3 w-3" />
                              {unit.position?.speed.toFixed(0) ?? '—'} km/h
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Satellite className="h-3 w-3" />
                              {unit.position?.satellites ?? 0}
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-[#737B72]">
                          {unit.sensors.length} sens.
                        </span>
                      </div>

                      {selected && unit.sensors.length > 0 && (
                        <div className="mt-3 grid grid-cols-2 gap-1.5">
                          {unit.sensors.slice(0, 6).map((sensor) => (
                            <div key={sensor.id} className="rounded-md bg-white px-2 py-1.5">
                              <div className="truncate text-xs text-[#737B72]">{sensor.name}</div>
                              <div className="truncate text-xs font-bold text-[#292F29]">
                                {sensor.formattedValue ?? '—'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="relative min-h-[440px] bg-slate-100">
            <WialonMap
              units={units}
              selectedUnitId={selectedUnitId}
              onSelectUnit={setSelectedUnitId}
            />
            {lastUpdate && (
              <div className="absolute right-3 top-3 z-[500] rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#53602E] shadow">
                Atualizado {lastUpdate.toLocaleTimeString('pt-PT')}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
    </div>
  )
}