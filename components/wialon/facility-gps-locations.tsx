'use client'

import { useEffect, useState } from 'react'
import { ExternalLink, MapPin } from 'lucide-react'

type FacilityGps = {
  id: string
  name: string
  unitId: number
  unitName: string | null
  unitFound: boolean
  connected: boolean
  lastCommunication: number
  position: { latitude: number; longitude: number } | null
  sensorsCount: number
}

function ago(seconds: number) {
  if (!seconds) return 'sem registo'
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - seconds)
  if (diff < 90) return 'agora'
  if (diff < 3600) return `há ${Math.round(diff / 60)} min`
  if (diff < 86400) return `há ${Math.round(diff / 3600)} h`
  return `há ${Math.round(diff / 86400)} d`
}

/** Localização de cada galpão, dada pelo GPS (unidade Wialon) onde estão os seus sensores. */
export default function FacilityGpsLocations() {
  const [facilities, setFacilities] = useState<FacilityGps[]>([])
  const [message, setMessage] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/environment/wialon/facilities', { cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => {
        if (!active) return
        setFacilities(Array.isArray(data.facilities) ? data.facilities : [])
        setMessage(data.ok ? '' : data.error || '')
      })
      .catch(() => active && setMessage('Não foi possível consultar a localização dos galpões.'))
      .finally(() => active && setLoaded(true))
    return () => { active = false }
  }, [])

  if (loaded && !facilities.length && !message) return null

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-[#292F29]">Localização dos galpões</h2>
        <p className="text-xs text-[#737B72]">Cada galpão tem um GPS (unidade Wialon) com todos os seus sensores; a posição vem desse GPS.</p>
      </div>
      {message && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{message}</div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {facilities.map((facility) => {
          const status = !facility.unitFound ? 'Unidade não encontrada' : !facility.connected ? 'Offline' : !facility.position ? 'Sem dados GPS' : 'Online'
          const ok = status === 'Online'
          return (
            <div key={facility.id} className="rounded-[20px] bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#292F29]">{facility.name}</p>
                  <p className="truncate text-xs text-[#737B72]">GPS: {facility.unitName ?? '—'} (ID {facility.unitId}) · {facility.sensorsCount} sensor(es)</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{status}</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-[#737B72]">
                {facility.position ? (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${facility.position.latitude}&mlon=${facility.position.longitude}#map=17/${facility.position.latitude}/${facility.position.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#53602E] hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {facility.position.latitude.toFixed(5)}, {facility.position.longitude.toFixed(5)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : <span>Sem posição</span>}
                <span>{ago(facility.lastCommunication)}</span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
