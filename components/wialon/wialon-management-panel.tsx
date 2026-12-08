'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  Bell,
  CarFront,
  Container,
  FileText,
  Layers3,
  MapPin,
  RefreshCw,
  Route,
  Search,
  UserRound,
  Users,
  Wifi,
} from 'lucide-react'
import { getClientJson, invalidateClientData } from '@/lib/client-data'

type Fleet = {
  updatedAt: string
  account: { id: number; name: string }
  accountLabel?: string
  units: Array<{
    id: number
    name: string
    connected: boolean
    position: { speed: number; latitude: number; longitude: number } | null
    sensors?: Array<{ id: number }>
  }>
  groups: Array<{ id: number; name: string; unitIds: number[] }>
  users: Array<{ id: number; name: string; lastLogin: number }>
  resources: Array<{ id: number; name: string }>
  drivers: Array<{ id: number; name: string; code: string; phone: string; description: string; assignedUnitId: number | null; resourceName: string }>
  driverGroups: Array<{ id: number; name: string; description: string; driverIds: number[] }>
  routes: Array<{ id: number; name: string; description: string; unitIds: number[]; checkpoints: Array<{ name: string; latitude: number; longitude: number }>; schedulesCount: number; ridesCount: number }>
  notifications: Array<{ id: number; name: string; text: string; disabled: boolean; alarmsCount: number; unitIds: number[]; triggerType: string; actionTypes: string[]; resourceName: string }>
  reportTemplates: Array<{ id: number; resourceId: number; resourceName: string; name: string; type: string }>
  geofences?: Array<{ id: number; resourceId: number; resourceName: string; name: string; description: string; zoneType: string; radiusMeters: number }>
  trailers?: Array<{ id: number; resourceId: number; resourceName: string; name: string; description: string; assignedUnitId: number | null }>
}

const tabs = [
  { id: 'units', label: 'Unidades', icon: CarFront },
  { id: 'groups', label: 'Grupos', icon: Layers3 },
  { id: 'drivers', label: 'Motoristas', icon: UserRound },
  { id: 'trailers', label: 'Atrelados', icon: Container },
  { id: 'geofences', label: 'Geocercas', icon: MapPin },
  { id: 'routes', label: 'Rotas', icon: Route },
  { id: 'notifications', label: 'Notificações', icon: Bell },
  { id: 'reports', label: 'Relatórios', icon: FileText },
  { id: 'users', label: 'Utilizadores', icon: Users },
] as const

export type FleetTab = (typeof tabs)[number]['id']

function Empty({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed border-[#D8DECC] bg-[#F8F9F5] p-8 text-center text-sm text-[#6B7488]">
      Ainda não há {label} visíveis nesta conta da frota. Se esperava encontrar dados, confirme as permissões do token de rastreamento.
    </div>
  )
}

function Table({ headers, rows }: { headers: string[]; rows: Array<Array<ReactNode>> }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E3E9F5]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[#F1F3EB] text-xs uppercase tracking-wide text-[#53602E]">
          <tr>
            {headers.map((header) => (
              <th className="px-4 py-3 font-semibold" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E3E9F5]">
          {rows.map((row, index) => (
            <tr className="bg-white" key={index}>
              {row.map((cell, cellIndex) => (
                <td className="px-4 py-3 text-[#3A4256]" key={cellIndex}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function WialonManagementPanel({ activeTab: initialActiveTab = 'units' }: { activeTab?: FleetTab }) {
  const [fleet, setFleet] = useState<Fleet | null>(null)
  const [activeTab, setActiveTab] = useState<FleetTab>(initialActiveTab)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedUnitId, setSelectedUnitId] = useState('')
  const [fromDate, setFromDate] = useState(() => new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10))
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [runningReportId, setRunningReportId] = useState<number | null>(null)
  const [reportTables, setReportTables] = useState<Array<{ name: string; headers: string[]; rows: string[][]; total: string[]; truncated: boolean }>>([])
  const [reportError, setReportError] = useState('')

  const loadFleet = useCallback(async (refresh = false) => {
    setLoading(true)
    try {
      if (refresh) invalidateClientData('/api/wialon/fleet')
      const result = await getClientJson<Fleet & { ok?: boolean; error?: string }>(
        refresh ? '/api/wialon/fleet?refresh=1' : '/api/wialon/fleet'
      )
      if (!result.ok) throw new Error(result.error || 'Não foi possível carregar os dados da frota.')
      setFleet(result)
      setSelectedUnitId((current) => current || String(result.units?.[0]?.id || ''))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar dados da frota.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFleet()
  }, [loadFleet])

  useEffect(() => {
    setActiveTab(initialActiveTab)
  }, [initialActiveTab])

  const unitNames = useMemo(() => new Map((fleet?.units || []).map((unit) => [unit.id, unit.name])), [fleet?.units])
  const geofences = fleet?.geofences || []
  const trailers = fleet?.trailers || []

  const runReport = async (template: Fleet['reportTemplates'][number]) => {
    if (!selectedUnitId) return
    setRunningReportId(template.id)
    setReportError('')
    setReportTables([])
    try {
      const response = await fetch('/api/wialon/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: template.resourceId,
          templateId: template.id,
          objectId: Number(selectedUnitId),
          from: Math.floor(new Date(`${fromDate}T00:00:00`).getTime() / 1000),
          to: Math.floor(new Date(`${toDate}T23:59:59`).getTime() / 1000),
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Não foi possível executar o relatório.')
      setReportTables(result.tables || [])
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Falha ao gerar relatório.')
    } finally {
      setRunningReportId(null)
    }
  }

  const exportReport = (tableName: string, headers: string[], rows: string[][]) => {
    const safeRows = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`))
    const csv = [
      headers.map((header) => `"${header.replaceAll('"', '""')}"`).join(';'),
      ...safeRows.map((row) => row.join(';')),
    ].join('\n')
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${tableName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'relatorio'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const q = search.trim().toLowerCase()

  const renderTab = () => {
    if (!fleet) return null
    switch (activeTab) {
      case 'units': {
        const list = fleet.units.filter((u) => !q || u.name.toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Unidade / Viatura', 'Estado', 'Velocidade', 'Sensores', 'Coordenadas']}
            rows={list.map((unit) => [
              <span key={unit.id} className="font-semibold">{unit.name}</span>,
              <span key={`${unit.id}-st`} className={`inline-flex items-center gap-1.5 font-medium ${unit.connected ? 'text-emerald-700' : 'text-red-600'}`}>
                <span className={`h-2 w-2 rounded-full ${unit.connected ? 'bg-emerald-600' : 'bg-red-500'}`} />
                {unit.connected ? 'Online' : 'Offline'}
              </span>,
              `${unit.position?.speed ?? 0} km/h`,
              unit.sensors?.length ?? 0,
              unit.position ? `${unit.position.latitude.toFixed(4)}, ${unit.position.longitude.toFixed(4)}` : '—',
            ])}
          />
        ) : (
          <Empty label="unidades" />
        )
      }
      case 'groups': {
        const list = fleet.groups.filter((g) => !q || g.name.toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Grupo', 'Qtd.', 'Unidades']}
            rows={list.map((group) => [
              <span key={group.id} className="font-semibold">{group.name}</span>,
              group.unitIds.length,
              group.unitIds.map((id) => unitNames.get(id) || `#${id}`).join(', ') || 'Sem unidades',
            ])}
          />
        ) : (
          <Empty label="grupos de unidades" />
        )
      }
      case 'drivers': {
        const list = fleet.drivers.filter(
          (d) => !q || [d.name, d.code, d.phone, d.resourceName].filter(Boolean).join(' ').toLowerCase().includes(q)
        )
        return list.length || fleet.driverGroups.length ? (
          <div className="space-y-5">
            {list.length > 0 && (
              <Table
                headers={['Motorista', 'Código', 'Telefone', 'Unidade atribuída', 'Recurso']}
                rows={list.map((driver) => [
                  <span key={driver.id} className="font-semibold">{driver.name}</span>,
                  driver.code || '—',
                  driver.phone || '—',
                  driver.assignedUnitId ? unitNames.get(driver.assignedUnitId) || `#${driver.assignedUnitId}` : 'Sem atribuição',
                  driver.resourceName || '—',
                ])}
              />
            )}
            {fleet.driverGroups.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-[#3A4256]">Grupos de motoristas</h3>
                <Table
                  headers={['Grupo', 'Motoristas']}
                  rows={fleet.driverGroups.map((group) => [
                    group.name,
                    group.driverIds.map((id) => fleet.drivers.find((d) => d.id === id)?.name || `#${id}`).join(', ') || 'Sem motoristas',
                  ])}
                />
              </div>
            )}
          </div>
        ) : (
          <Empty label="motoristas" />
        )
      }
      case 'trailers': {
        const list = trailers.filter((t) => !q || [t.name, t.description, t.resourceName].filter(Boolean).join(' ').toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Atrelado / Reboque', 'Descrição', 'Unidade atribuída', 'Recurso']}
            rows={list.map((t) => [
              <span key={t.id} className="font-semibold">{t.name}</span>,
              t.description || '—',
              t.assignedUnitId ? unitNames.get(t.assignedUnitId) || `#${t.assignedUnitId}` : 'Sem atribuição',
              t.resourceName || '—',
            ])}
          />
        ) : (
          <Empty label="atrelados" />
        )
      }
      case 'geofences': {
        const list = geofences.filter((z) => !q || [z.name, z.description, z.resourceName].filter(Boolean).join(' ').toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Geocerca / Zona', 'Tipo', 'Raio / Largura', 'Descrição', 'Recurso']}
            rows={list.map((zone) => [
              <span key={zone.id} className="font-semibold">{zone.name}</span>,
              zone.zoneType,
              zone.radiusMeters ? `${zone.radiusMeters} m` : '—',
              zone.description || '—',
              zone.resourceName || '—',
            ])}
          />
        ) : (
          <Empty label="geocercas" />
        )
      }
      case 'routes': {
        const list = fleet.routes.filter((r) => !q || r.name.toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Rota', 'Unidades', 'Pontos', 'Horários', 'Viagens']}
            rows={list.map((route) => [
              <span key={route.id} className="font-semibold">{route.name}</span>,
              route.unitIds.map((id) => unitNames.get(id) || `#${id}`).join(', ') || '—',
              route.checkpoints.length,
              route.schedulesCount,
              route.ridesCount,
            ])}
          />
        ) : (
          <Empty label="rotas" />
        )
      }
      case 'notifications': {
        const list = fleet.notifications.filter((n) => !q || [n.name, n.triggerType, n.resourceName].filter(Boolean).join(' ').toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Notificação', 'Estado', 'Gatilho', 'Ações', 'Unidades', 'Ocorrências']}
            rows={list.map((n) => [
              <span key={n.id} className="font-semibold">{n.name}</span>,
              n.disabled ? 'Desativada' : 'Ativa',
              n.triggerType || '—',
              n.actionTypes.join(', ') || '—',
              n.unitIds.map((id) => unitNames.get(id) || `#${id}`).join(', ') || '—',
              n.alarmsCount,
            ])}
          />
        ) : (
          <Empty label="notificações configuradas" />
        )
      }
      case 'reports': {
        const list = fleet.reportTemplates.filter((t) => !q || [t.name, t.resourceName, t.type].filter(Boolean).join(' ').toLowerCase().includes(q))
        return (
          <div className="space-y-4">
            {!list.length ? (
              <Empty label="modelos de relatório" />
            ) : (
              <>
                <div className="grid gap-3 rounded-lg border border-[#E3E9F5] bg-[#F8F9F5] p-4 md:grid-cols-[1fr_1fr_1fr_auto]">
                  <label className="text-xs font-semibold text-[#53602E]">
                    Unidade
                    <select className="mt-1 block w-full rounded-lg border border-[#E3E9F5] bg-white p-2 text-sm text-[#3A4256] outline-none focus:border-[#53602E]" value={selectedUnitId} onChange={(e) => setSelectedUnitId(e.target.value)}>
                      {fleet.units.map((unit) => (
                        <option value={unit.id} key={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#53602E]">
                    De
                    <input className="mt-1 block w-full rounded-lg border border-[#E3E9F5] bg-white p-2 text-sm text-[#3A4256] outline-none focus:border-[#53602E]" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                  </label>
                  <label className="text-xs font-semibold text-[#53602E]">
                    Até
                    <input className="mt-1 block w-full rounded-lg border border-[#E3E9F5] bg-white p-2 text-sm text-[#3A4256] outline-none focus:border-[#53602E]" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                  </label>
                  <div className="flex items-end text-xs text-[#6B7488]">Intervalo máximo: 90 dias</div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {list.map((template) => (
                    <div className="flex flex-col gap-3 rounded-xl border border-[#E3E9F5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between" key={`${template.resourceId}-${template.id}`}>
                      <div>
                        <p className="font-semibold text-[#3A4256]">{template.name}</p>
                        <p className="mt-1 text-xs text-[#6B7488]">
                          {template.resourceName}
                          {template.type ? ` · ${template.type}` : ''}
                        </p>
                      </div>
                      <button
                        className="shrink-0 rounded-lg bg-[#53602E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D4A2C] disabled:opacity-50"
                        disabled={!selectedUnitId || runningReportId !== null}
                        onClick={() => void runReport(template)}
                      >
                        {runningReportId === template.id ? 'A gerar…' : 'Gerar relatório'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {reportError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{reportError}</p>}
            {reportTables.map((table, index) => (
              <div key={`${table.name}-${index}`} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-[#3A4256]">{table.name}</h3>
                  {table.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => exportReport(table.name, table.headers, table.rows)}
                      className="rounded-lg border border-[#E3E9F5] px-3 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]"
                    >
                      Exportar CSV
                    </button>
                  )}
                </div>
                {table.rows.length ? (
                  <Table
                    headers={table.headers.length ? table.headers : table.rows[0].map((_, i) => `Coluna ${i + 1}`)}
                    rows={table.rows.map((row) => row)}
                  />
                ) : (
                  <p className="text-sm text-[#6B7488]">Sem linhas neste período.</p>
                )}
                {table.total.length > 0 && <p className="text-xs text-[#53602E]">Totais: {table.total.join(' · ')}</p>}
                {table.truncated && <p className="text-xs text-[#6B7488]">Foram apresentados os primeiros 250 registos.</p>}
              </div>
            ))}
            {fleet.reportTemplates.length > 0 && fleet.units.length === 0 && (
              <p className="text-sm text-amber-700">A conta não tem unidades disponíveis para executar relatórios.</p>
            )}
          </div>
        )
      }
      case 'users': {
        const list = fleet.users.filter((u) => !q || u.name.toLowerCase().includes(q))
        return list.length ? (
          <Table
            headers={['Utilizador', 'Último acesso']}
            rows={list.map((user) => [
              <span key={user.id} className="font-semibold">{user.name}</span>,
              user.lastLogin ? new Date(user.lastLogin * 1000).toLocaleString('pt-MZ') : '—',
            ])}
          />
        ) : (
          <Empty label="utilizadores" />
        )
      }
    }
  }

  return (
    <section id="fleet-management" className="space-y-4 py-2">
      <div className="flex flex-col gap-3 border-b border-[#E3E9F5] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-sans text-base font-bold text-[#3A4256]">
          {tabs.find((tab) => tab.id === activeTab)?.label ?? 'Frota'}
        </h2>
        <button
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E3E9F5] px-3 py-1.5 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB] disabled:opacity-50"
          onClick={() => void loadFleet(true)}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{error}</p>
            <p className="mt-1 text-xs">Confirme se o token da conta de frota tem permissão de leitura para os recursos da frota.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {fleet && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7488]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F3EB] px-3 py-1 font-medium text-[#3A4256]">
                  <Wifi className="h-3.5 w-3.5 text-[#53602E]" />
                  {fleet.accountLabel || fleet.account.name || 'Conta da frota'}
                </span>
                <span>Atualizado {new Date(fleet.updatedAt).toLocaleTimeString('pt-MZ')}</span>
              </div>
            )}
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7488]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar nesta aba..."
                className="w-full rounded-lg border border-[#E3E9F5] bg-white py-1.5 pl-8 pr-3 text-xs text-[#3A4256] outline-none focus:border-[#53602E]"
              />
            </div>
          </div>

          <div>
            {loading && !fleet ? <p className="p-8 text-center text-sm text-[#6B7488]">A carregar dados da frota…</p> : renderTab()}
          </div>
        </>
      )}
    </section>
  )
}
