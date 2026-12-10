'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  Container,
  FileText,
  Fuel,
  Gauge,
  History,
  LayoutDashboard,
  Layers3,
  MapPin,
  Route,
  Thermometer,
  Truck,
  UserRound,
  Users,
  Settings,
} from 'lucide-react'
import FleetAccountBar from '@/components/wialon/fleet-account-bar'
import WialonMapPanel from '@/components/wialon/wialon-map-panel'
import WialonManagementPanel, { type FleetTab } from '@/components/wialon/wialon-management-panel'
import FleetInsights from '@/components/wialon/fleet-insights'
import ReportCenter from '@/components/wialon/report-center'

type FleetArea = 'map' | 'overview' | 'fuel' | 'mileage' | 'history' | FleetTab | 'system'

const FLEET_AREAS: Array<{ id: FleetArea; label: string; icon: typeof MapPin; href?: string }> = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'map', label: 'Mapa GPS', icon: MapPin },
  { id: 'units', label: 'Viaturas', icon: Truck },
  { id: 'fuel', label: 'Combustível', icon: Fuel },
  { id: 'mileage', label: 'Quilometragem', icon: Gauge },
  { id: 'drivers', label: 'Motoristas', icon: UserRound },
  { id: 'reports', label: 'Centro de Relatórios', icon: FileText },
  { id: 'history', label: 'Histórico', icon: History },
  { id: 'groups', label: 'Grupos', icon: Layers3 },
  { id: 'trailers', label: 'Atrelados', icon: Container },
  { id: 'geofences', label: 'Geocercas', icon: MapPin },
  { id: 'routes', label: 'Percursos', icon: Route },
  { id: 'notifications', label: 'Notificações', icon: Bell },
  { id: 'users', label: 'Utilizadores', icon: Users },
  { id: 'system', label: 'Sistema', icon: Settings },
  { id: 'map', label: 'Abastecimentos', icon: Fuel, href: '/modules/supplies' },
  { id: 'map', label: 'Sensores dos galpões', icon: Thermometer, href: '/modules/environment/wialon' },
]

export default function FleetPage() {
  const [activeArea, setActiveArea] = useState<FleetArea>('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    const applyHash = () => {
      const value = window.location.hash.replace('#fleet-', '')
      const match = FLEET_AREAS.find((area) => area.id === value)
      if (match) setActiveArea(match.id)
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])

  function selectArea(area: FleetArea) {
    setActiveArea(area)
    window.history.replaceState(null, '', `#fleet-${area}`)
  }

  return (
    <div className="space-y-4 font-sans">
      <nav className="sticky top-0 z-40 -mx-4 border-b border-white/10 bg-[#3D4A2C] px-4 py-1.5 text-white shadow-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" aria-label="Áreas da frota">
        <button
          type="button"
          aria-expanded={mobileMenuOpen}
          aria-controls="fleet-area-options"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold md:hidden"
        >
          <span>{FLEET_AREAS.find((area) => !area.href && area.id === activeArea)?.label ?? 'Frota'}</span>
          <span aria-hidden="true">{mobileMenuOpen ? '−' : '+'}</span>
        </button>
        <div
          id="fleet-area-options"
          className={`${mobileMenuOpen ? 'grid' : 'hidden'} grid-cols-2 gap-1 md:flex md:flex-wrap md:items-center`}
        >
          {FLEET_AREAS.map(({ id, label, icon: Icon, href }) => {
            const classes = `inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold ${
              !href && activeArea === id ? 'bg-[#53602E] text-white shadow-sm' : 'text-[#E9EEDC]/80 hover:bg-white/10 hover:text-white'
            }`
            return href ? (
              <Link href={href} key={label} className={classes} onClick={() => setMobileMenuOpen(false)}>
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  selectArea(id)
                  setMobileMenuOpen(false)
                }}
                key={label}
                className={classes}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {activeArea === 'system' && <FleetAccountBar />}
      {activeArea === 'map' && <WialonMapPanel endpoint="/api/wialon/units?full=1" />}
      {(activeArea === 'overview' || activeArea === 'fuel' || activeArea === 'mileage') && (
        <FleetInsights view={activeArea} onOpenReports={() => selectArea('reports')} />
      )}
      {activeArea === 'reports' && <ReportCenter key="run" initialTab="run" />}
      {activeArea === 'history' && <ReportCenter key="history" initialTab="history" />}
      {activeArea === 'drivers' && (
        <div className="space-y-8">
          <FleetInsights view="drivers" />
          <WialonManagementPanel activeTab="drivers" />
        </div>
      )}
      {activeArea !== 'map' && activeArea !== 'system' && activeArea !== 'overview' && activeArea !== 'fuel' && activeArea !== 'mileage' &&
        activeArea !== 'reports' && activeArea !== 'history' && activeArea !== 'drivers' && (
        <WialonManagementPanel activeTab={activeArea} />
      )}
    </div>
  )
}