'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import FacilityGpsLocations from '@/components/wialon/facility-gps-locations'
import Link from 'next/link'
import {
  Activity,
  ChevronLeft,
  Droplets,
  Edit2,
  Fan,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Thermometer,
  Trash2,
  Warehouse,
  X,
  Zap,
} from 'lucide-react'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import type { WialonSensor, WialonUnit } from '@/lib/wialon-types'

type SensorType = 'temperature' | 'humidity' | 'ventilation' | 'energy' | 'co2' | 'ammonia' | 'other'

interface FacilityOption {
  id: string
  name: string
}

interface FacilitySensorMapping {
  id: string
  facility_id: string
  facility_name?: string | null
  wialon_unit_id: number
  wialon_unit_name?: string | null
  wialon_sensor_id: number
  sensor_name: string
  sensor_type: SensorType
  parameter_name?: string | null
  unit_label?: string | null
  min_threshold?: number | null
  max_threshold?: number | null
  is_active: boolean
  notes?: string | null
}

interface AccountInfo {
  has_client_account: boolean
  account_label: string | null
  api_host: string
  token_preview: string | null
  ingest_secret?: string | null
  is_active: boolean
  has_system_fallback: boolean
  migration_required?: boolean
}

interface SensorFormState {
  facility_id: string
  wialon_unit_id: string
  wialon_unit_name: string
  wialon_sensor_id: string
  sensor_name: string
  sensor_type: SensorType
  parameter_name: string
  unit_label: string
  min_threshold: string
  max_threshold: string
  notes: string
}

const SENSOR_TYPE_LABELS: Record<SensorType, string> = {
  temperature: 'Temperatura',
  humidity: 'Humidade',
  ventilation: 'Ventilação',
  energy: 'Energia',
  co2: 'CO₂',
  ammonia: 'Amónia (NH₃)',
  other: 'Outro',
}

function inferSensorType(sensor: WialonSensor): SensorType {
  const text = `${sensor.name} ${sensor.parameter} ${sensor.unit} ${sensor.type}`.toLowerCase()
  if (/hum|umidad|rh|%/.test(text) && !/temp/.test(text)) return 'humidity'
  if (/temp|°c|celsius/.test(text)) return 'temperature'
  if (/ventil|fan|exaust|rpm|fluxo/.test(text)) return 'ventilation'
  if (/energ|kwh|watt|corrente|tens[aã]o|volt|amp/.test(text)) return 'energy'
  if (/co2/.test(text)) return 'co2'
  if (/nh3|am[oô]nia/.test(text)) return 'ammonia'
  return 'other'
}

function emptySensorForm(defaultFacilityId = ''): SensorFormState {
  return {
    facility_id: defaultFacilityId,
    wialon_unit_id: '',
    wialon_unit_name: '',
    wialon_sensor_id: '',
    sensor_name: '',
    sensor_type: 'temperature',
    parameter_name: '',
    unit_label: '',
    min_threshold: '',
    max_threshold: '',
    notes: '',
  }
}

export default function WialonEnvironmentPanel() {
  const [units, setUnits] = useState<WialonUnit[]>([])
  const [mappings, setMappings] = useState<FacilitySensorMapping[]>([])
  const [facilities, setFacilities] = useState<FacilityOption[]>([])
  const [account, setAccount] = useState<AccountInfo | null>(null)
  const [activeSource, setActiveSource] = useState<'client' | 'system' | null>(null)
  const [activeAccountLabel, setActiveAccountLabel] = useState<string | null>(null)
  const [migrationRequired, setMigrationRequired] = useState(false)

  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const [facilityFilter, setFacilityFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | SensorType>('all')

  // Modal Conta Wialon
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [accountLabelInput, setAccountLabelInput] = useState('')
  const [apiHostInput, setApiHostInput] = useState('https://hst-api.wialon.com')
  const [tokenInput, setTokenInput] = useState('')
  const [accountError, setAccountError] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)

  // Modal Sensor <-> Galpão
  const [sensorModalOpen, setSensorModalOpen] = useState(false)
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null)
  const [sensorForm, setSensorForm] = useState<SensorFormState>(emptySensorForm())
  const [sensorFormError, setSensorFormError] = useState('')
  const [savingSensor, setSavingSensor] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [liveRes, accountRes, facilitiesRes] = await Promise.all([
        fetch('/api/environment/wialon/live', { cache: 'no-store' }),
        fetch('/api/environment/wialon/account', { cache: 'no-store' }),
        fetch('/api/facilities', { cache: 'no-store' }),
      ])

      const liveData = await liveRes.json().catch(() => ({}))
      const accountData = await accountRes.json().catch(() => null)
      const facilitiesData = await facilitiesRes.json().catch(() => [])

      if (Array.isArray(facilitiesData)) {
        setFacilities(facilitiesData.map((f: { id: string; name: string }) => ({ id: f.id, name: f.name })))
      }
      if (accountData && !accountData.error) {
        setAccount(accountData)
      }

      setUnits(Array.isArray(liveData.units) ? liveData.units : [])
      setMappings(Array.isArray(liveData.mappings) ? liveData.mappings : [])
      setActiveSource(liveData.source ?? null)
      setActiveAccountLabel(liveData.accountLabel ?? null)
      setMigrationRequired(Boolean(liveData.migrationRequired || accountData?.migration_required))
      setUpdatedAt(new Date())
      setError(liveData.ok === false ? liveData.error || 'Não foi possível consultar o Wialon.' : '')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao carregar sensores Wialon.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), 20000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const liveSensorByKey = useMemo(() => {
    const map = new Map<string, { unit: WialonUnit; sensor: WialonSensor }>()
    for (const unit of units) {
      for (const sensor of unit.sensors) {
        map.set(`${unit.id}:${sensor.id}`, { unit, sensor })
      }
    }
    return map
  }, [units])

  const mappingByKey = useMemo(() => {
    const map = new Map<string, FacilitySensorMapping>()
    for (const m of mappings) {
      map.set(`${m.wialon_unit_id}:${m.wialon_sensor_id}`, m)
    }
    return map
  }, [mappings])

  const allWialonRows = useMemo(
    () => units.flatMap((unit) => unit.sensors.map((sensor) => ({ unit, sensor }))),
    [units]
  )

  const filteredMappings = useMemo(() => {
    return mappings.filter((m) => {
      if (facilityFilter !== 'all' && m.facility_id !== facilityFilter) return false
      if (typeFilter !== 'all' && m.sensor_type !== typeFilter) return false
      return true
    })
  }, [mappings, facilityFilter, typeFilter])

  const monitoredFacilitiesCount = useMemo(
    () => new Set(mappings.map((m) => m.facility_id)).size,
    [mappings]
  )

  function openAccountModal() {
    setAccountLabelInput(account?.account_label || '')
    setApiHostInput(account?.api_host || 'https://hst-api.wialon.com')
    setTokenInput('')
    setAccountError('')
    setAccountModalOpen(true)
  }

  async function handleSaveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAccountError('')
    try {
      setSavingAccount(true)
      const response = await fetch('/api/environment/wialon/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_label: accountLabelInput.trim() || null,
          api_host: apiHostInput.trim() || 'https://hst-api.wialon.com',
          wialon_token: tokenInput.trim() || undefined,
          is_active: true,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar a conta Wialon.')
      }
      setAccountModalOpen(false)
      await refresh()
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Erro ao guardar conta Wialon.')
    } finally {
      setSavingAccount(false)
    }
  }

  async function handleRemoveAccount() {
    try {
      setSavingAccount(true)
      const response = await fetch('/api/environment/wialon/account', { method: 'DELETE' })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload?.error || 'Erro ao remover conta.')
      }
      setAccountModalOpen(false)
      await refresh()
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Erro ao remover conta Wialon.')
    } finally {
      setSavingAccount(false)
    }
  }

  async function handleSyncToHistory() {
    try {
      setSyncing(true)
      setSyncMessage('')
      const response = await fetch('/api/environment/wialon/sync', { method: 'POST' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha na sincronização.')
      setSyncMessage(
        `Sincronização concluída: ${payload.recorded ?? 0} leitura(s) gravada(s), ${payload.alerts_created ?? 0} alerta(s) criado(s).`
      )
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar leituras.')
    } finally {
      setSyncing(false)
    }
  }

  function handleCopyWebhook() {
    if (!account?.ingest_secret || typeof window === 'undefined') return
    const url = `${window.location.origin}/api/environment/wialon/ingest?token=${account.ingest_secret}`
    void navigator.clipboard.writeText(url)
    setCopiedWebhook(true)
    window.setTimeout(() => setCopiedWebhook(false), 2500)
  }

  function openManualSensorModal() {
    setEditingMappingId(null)
    setSensorForm(emptySensorForm(facilities[0]?.id || ''))
    setSensorFormError('')
    setSensorModalOpen(true)
  }

  function openAssignFromLive(unit: WialonUnit, sensor: WialonSensor) {
    const existing = mappingByKey.get(`${unit.id}:${sensor.id}`)
    if (existing) {
      openEditMappingModal(existing)
      return
    }
    setEditingMappingId(null)
    setSensorForm({
      facility_id: facilities[0]?.id || '',
      wialon_unit_id: String(unit.id),
      wialon_unit_name: unit.name,
      wialon_sensor_id: String(sensor.id),
      sensor_name: sensor.name,
      sensor_type: inferSensorType(sensor),
      parameter_name: sensor.parameter || '',
      unit_label: sensor.unit || '',
      min_threshold: '',
      max_threshold: '',
      notes: '',
    })
    setSensorFormError('')
    setSensorModalOpen(true)
  }

  function openEditMappingModal(mapping: FacilitySensorMapping) {
    setEditingMappingId(mapping.id)
    setSensorForm({
      facility_id: mapping.facility_id,
      wialon_unit_id: String(mapping.wialon_unit_id),
      wialon_unit_name: mapping.wialon_unit_name || '',
      wialon_sensor_id: String(mapping.wialon_sensor_id),
      sensor_name: mapping.sensor_name,
      sensor_type: mapping.sensor_type,
      parameter_name: mapping.parameter_name || '',
      unit_label: mapping.unit_label || '',
      min_threshold: mapping.min_threshold != null ? String(mapping.min_threshold) : '',
      max_threshold: mapping.max_threshold != null ? String(mapping.max_threshold) : '',
      notes: mapping.notes || '',
    })
    setSensorFormError('')
    setSensorModalOpen(true)
  }

  async function handleSaveSensor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSensorFormError('')

    if (!sensorForm.facility_id) {
      setSensorFormError('Selecione o galpão a associar.')
      return
    }
    const unitId = Number(sensorForm.wialon_unit_id)
    const sensorId = Number(sensorForm.wialon_sensor_id)
    if (!Number.isInteger(unitId) || unitId <= 0 || !Number.isInteger(sensorId) || sensorId <= 0) {
      setSensorFormError('Indique IDs numéricos válidos para a unidade e o sensor Wialon.')
      return
    }
    if (!sensorForm.sensor_name.trim()) {
      setSensorFormError('Indique o nome do sensor.')
      return
    }

    try {
      setSavingSensor(true)
      const url = editingMappingId
        ? `/api/environment/wialon/sensors/${editingMappingId}`
        : '/api/environment/wialon/sensors'
      const method = editingMappingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facility_id: sensorForm.facility_id,
          wialon_unit_id: unitId,
          wialon_unit_name: sensorForm.wialon_unit_name.trim() || null,
          wialon_sensor_id: sensorId,
          sensor_name: sensorForm.sensor_name.trim(),
          sensor_type: sensorForm.sensor_type,
          parameter_name: sensorForm.parameter_name.trim() || null,
          unit_label: sensorForm.unit_label.trim() || null,
          min_threshold: sensorForm.min_threshold.trim() ? Number(sensorForm.min_threshold) : null,
          max_threshold: sensorForm.max_threshold.trim() ? Number(sensorForm.max_threshold) : null,
          notes: sensorForm.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o sensor.')
      }
      setSensorModalOpen(false)
      await refresh()
    } catch (err) {
      setSensorFormError(err instanceof Error ? err.message : 'Erro ao guardar associação do sensor.')
    } finally {
      setSavingSensor(false)
    }
  }

  async function handleDeleteMapping() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/environment/wialon/sensors/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao remover associação do sensor.')
      setDeleteId(null)
      await refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao remover associação.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/modules/environment"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Ambiência
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[#292F29] sm:text-3xl">Sensores Wialon</h1>
          <p className="mt-1 text-sm text-[#737B72]">
            Configure a conta Wialon da exploração e associe o ID de cada sensor ao respetivo galpão.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openAccountModal}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8]"
          >
            <KeyRound className="h-4 w-4 text-[#34472D]" />
            Conta Wialon
          </button>
          <button
            type="button"
            onClick={openManualSensorModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            Associar sensor por ID
          </button>
          <button
            type="button"
            onClick={() => void handleSyncToHistory()}
            disabled={syncing || loading}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            <Activity className="h-4 w-4 text-[#34472D]" />
            {syncing ? 'A sincronizar…' : 'Gravar leituras agora'}
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#DCE7D4] px-4 py-2.5 text-sm font-bold text-[#292F29] hover:bg-[#b8e8dc] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Navegação rápida para as restantes áreas de Ambiência */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Outras áreas de Ambiência:</span>
        <Link href="/modules/environment/temperature" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Thermometer className="h-3.5 w-3.5 text-[#34472D]" />
          Temperatura
        </Link>
        <Link href="/modules/environment/humidity" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Droplets className="h-3.5 w-3.5 text-[#34472D]" />
          Humidade
        </Link>
        <Link href="/modules/environment/ventilation" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Fan className="h-3.5 w-3.5 text-[#34472D]" />
          Ventilação
        </Link>
        <Link href="/modules/environment/energy" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Zap className="h-3.5 w-3.5 text-[#34472D]" />
          Energia
        </Link>
      </div>

      {migrationRequired && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          As tabelas <code>wialon_accounts</code> e <code>facility_sensors</code> ainda não foram criadas no Supabase.
          Execute <code>supabase/migrations/14_wialon_environment_sensors.sql</code> no SQL Editor para guardar a conta do cliente e os IDs por galpão.
        </div>
      )}

      {/* Estado da conta Wialon ativa */}
      <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E5E8E2] bg-white p-4 shadow-card sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-[#EDF2E8] p-2.5 text-[#34472D]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[#292F29]">
                {activeAccountLabel || account?.account_label || 'Conta Wialon não configurada'}
              </p>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                activeSource === 'client'
                  ? 'bg-emerald-50 text-emerald-700'
                  : activeSource === 'system'
                    ? 'bg-sky-50 text-sky-700'
                    : 'bg-slate-100 text-slate-600'
              }`}>
                {activeSource === 'client'
                  ? 'Conta própria do cliente'
                  : activeSource === 'system'
                    ? 'Conta padrão do sistema'
                    : 'Sem ligação'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#737B72]">
              Host: {account?.api_host || 'https://hst-api.wialon.com'}
              {account?.token_preview ? ` • Token: ${account.token_preview}` : ''}
              {updatedAt ? ` • Atualizado às ${updatedAt.toLocaleTimeString('pt-MZ')}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {account?.ingest_secret && (
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="rounded-xl border border-[#E5E8E2] bg-[#F8F9F6] px-3.5 py-2 text-xs font-semibold text-[#292F29] hover:bg-[#EDF2E8]"
            >
              {copiedWebhook ? 'URL Webhook copiado!' : 'Copiar URL Webhook Wialon'}
            </button>
          )}
          <button
            type="button"
            onClick={openAccountModal}
            className="rounded-xl border border-[#E5E8E2] px-3.5 py-2 text-xs font-semibold text-[#292F29] hover:bg-[#EDF2E8]"
          >
            {account?.has_client_account ? 'Alterar conta Wialon' : 'Ligar conta do cliente'}
          </button>
        </div>
      </div>

      {syncMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {syncMessage}
        </div>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">Unidades Wialon</p>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : units.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">Sensores detetados</p>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{loading ? '…' : allWialonRows.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">Sensores por galpão</p>
          <p className="mt-2 text-2xl font-bold text-[#34472D]">{mappings.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">Galpões monitorizados</p>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{monitoredFacilitiesCount}</p>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {error}
        </div>
      )}

      <FacilityGpsLocations />

      {/* Secção 1: Sensores associados aos galpões */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#292F29]">Sensores associados aos galpões</h2>
            <p className="text-xs text-[#737B72]">
              Cada galpão recebe leituras a partir do ID da unidade e do ID do sensor configurados abaixo.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              aria-label="Filtrar por galpão"
              className="rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-xs font-medium text-[#292F29] outline-none focus:border-primary"
            >
              <option value="all">Todos os galpões</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | SensorType)}
              aria-label="Filtrar por tipo de sensor"
              className="rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-xs font-medium text-[#292F29] outline-none focus:border-primary"
            >
              <option value="all">Todos os tipos</option>
              {Object.entries(SENSOR_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredMappings.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[#E5E8E2] bg-white p-8 text-center">
            <Warehouse className="mx-auto h-7 w-7 text-[#737B72]" />
            <p className="mt-2 text-sm font-semibold text-[#292F29]">Nenhum sensor associado a galpões</p>
            <p className="mt-1 text-xs text-[#737B72]">
              Clique em &ldquo;Associar sensor por ID&rdquo; ou escolha um sensor da conta Wialon abaixo para o vincular a um galpão.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredMappings.map((mapping) => {
              const live = liveSensorByKey.get(`${mapping.wialon_unit_id}:${mapping.wialon_sensor_id}`)
              const rawVal = live?.sensor.value
              const numericVal = typeof rawVal === 'number' ? rawVal : null
              const outOfRange =
                numericVal !== null &&
                ((mapping.min_threshold != null && numericVal < Number(mapping.min_threshold)) ||
                  (mapping.max_threshold != null && numericVal > Number(mapping.max_threshold)))

              return (
                <article
                  key={mapping.id}
                  className={`rounded-[20px] border bg-white p-5 shadow-card ${
                    outOfRange ? 'border-red-300' : 'border-[#E5E8E2]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#292F29]">
                        <Warehouse className="h-3 w-3 text-[#34472D]" />
                        {mapping.facility_name || 'Galpão'}
                      </span>
                      <h3 className="mt-2 truncate font-bold text-[#292F29]">{mapping.sensor_name}</h3>
                      <p className="text-xs text-[#737B72]">
                        {SENSOR_TYPE_LABELS[mapping.sensor_type] || mapping.sensor_type}
                        {mapping.wialon_unit_name ? ` • ${mapping.wialon_unit_name}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditMappingModal(mapping)}
                        title="Editar associação"
                        className="rounded-lg p-1.5 text-[#34472D] hover:bg-[#EDF2E8]"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(mapping.id)}
                        title="Desassociar sensor"
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <p className={`text-3xl font-bold ${outOfRange ? 'text-red-600' : 'text-[#292F29]'}`}>
                      {live
                        ? live.sensor.formattedValue ?? (live.sensor.value == null ? '—' : String(live.sensor.value))
                        : '—'}
                      <span className="ml-1 text-sm font-medium text-[#737B72]">
                        {live?.sensor.unit || mapping.unit_label || ''}
                      </span>
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      live?.unit.connected
                        ? 'bg-emerald-50 text-emerald-700'
                        : live
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-amber-50 text-amber-800'
                    }`}>
                      {live ? (live.unit.connected ? 'Online' : 'Offline') : 'Sem leitura ativa'}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-[#EDF2E8] pt-2.5 text-[11px] text-[#737B72]">
                    <span>Unidade ID: <strong className="text-[#292F29]">{mapping.wialon_unit_id}</strong></span>
                    <span>Sensor ID: <strong className="text-[#292F29]">{mapping.wialon_sensor_id}</strong></span>
                    {(mapping.min_threshold != null || mapping.max_threshold != null) && (
                      <span>
                        Limites: {mapping.min_threshold ?? '—'} a {mapping.max_threshold ?? '—'} {mapping.unit_label || ''}
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Secção 2: Todos os sensores disponíveis na conta Wialon */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-[#292F29]">Sensores na conta Wialon</h2>
          <p className="text-xs text-[#737B72]">
            Sensores encontrados automaticamente na conta Wialon ligada. Clique em &ldquo;Associar a galpão&rdquo; para vincular o ID ao galpão.
          </p>
        </div>

        {loading && allWialonRows.length === 0 ? (
          <div className="rounded-[20px] border border-[#E5E8E2] bg-white p-10 text-center text-sm text-[#737B72]">
            A carregar sensores do Wialon…
          </div>
        ) : allWialonRows.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[#E5E8E2] bg-white p-10 text-center">
            <Activity className="mx-auto h-8 w-8 text-[#737B72]" />
            <p className="mt-3 text-sm font-semibold text-[#34472D]">Nenhum sensor encontrado na conta Wialon</p>
            <p className="mt-1 text-xs text-[#737B72]">
              Verifique a conta Wialon configurada ou associe manualmente pelo ID da unidade e do sensor.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {allWialonRows.map(({ unit, sensor }) => {
              const assigned = mappingByKey.get(`${unit.id}:${sensor.id}`)
              return (
                <article key={`${unit.id}-${sensor.id}`} className="rounded-[20px] border border-[#E5E8E2] bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold uppercase tracking-wide text-[#737B72]">{unit.name}</p>
                      <h3 className="mt-1 truncate font-bold text-[#292F29]">{sensor.name}</h3>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      unit.connected ? 'bg-[#EDF2E8] text-[#34472D]' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {unit.connected ? 'Ligada' : 'Sem ligação'}
                    </span>
                  </div>

                  <p className="mt-4 text-3xl font-bold text-[#292F29]">
                    {sensor.formattedValue ?? (sensor.value == null ? '—' : String(sensor.value))}
                    <span className="ml-1 text-sm font-medium text-[#737B72]">{sensor.unit}</span>
                  </p>

                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#737B72]">
                    <span>Unidade ID: <strong className="text-[#292F29]">{unit.id}</strong></span>
                    <span>Sensor ID: <strong className="text-[#292F29]">{sensor.id}</strong></span>
                    {sensor.parameter && <span>Parâmetro: {sensor.parameter}</span>}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#EDF2E8] pt-3">
                    {assigned ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <Warehouse className="h-3 w-3" />
                        {assigned.facility_name || 'Associado'}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#737B72]">Não associado</span>
                    )}
                    <button
                      type="button"
                      onClick={() => openAssignFromLive(unit, sensor)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F8F9F6] px-3 py-1.5 text-xs font-semibold text-[#292F29] hover:bg-[#EDF2E8]"
                    >
                      <Link2 className="h-3.5 w-3.5 text-[#34472D]" />
                      {assigned ? 'Editar galpão' : 'Associar a galpão'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Modal Configurar Conta Wialon */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">Conta Wialon do cliente</h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Cada exploração pode ligar a sua própria conta Wialon através do token de acesso.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[#292F29]">
                Nome / Identificação da conta (opcional)
                <input
                  type="text"
                  value={accountLabelInput}
                  onChange={(e) => setAccountLabelInput(e.target.value)}
                  placeholder="Ex: Aviário Maputo - Wialon"
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Servidor / API Host Wialon
                <input
                  type="url"
                  required
                  value={apiHostInput}
                  onChange={(e) => setApiHostInput(e.target.value)}
                  placeholder="https://hst-api.wialon.com"
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#292F29]">
                Token Wialon {account?.has_client_account ? `(atual: ${account.token_preview})` : ''}
                <input
                  type="password"
                  required={!account?.has_client_account}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={account?.has_client_account ? 'Deixe vazio para manter o token atual' : 'Cole aqui o token Wialon de 72 caracteres'}
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              {accountError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {accountError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {account?.has_client_account ? (
                  <button
                    type="button"
                    disabled={savingAccount}
                    onClick={() => void handleRemoveAccount()}
                    className="rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Remover conta do cliente
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountModalOpen(false)}
                    className="rounded-xl border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {savingAccount ? 'A validar…' : 'Testar e guardar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Associar / Editar Sensor por Galpão */}
      {sensorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingMappingId ? 'Editar sensor do galpão' : 'Associar sensor Wialon ao galpão'}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Vincule o ID da unidade e o ID do sensor Wialon ao galpão correspondente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSensorModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSensor} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Galpão
                  <select
                    required
                    value={sensorForm.facility_id}
                    onChange={(e) => setSensorForm((f) => ({ ...f, facility_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Selecione o galpão…</option>
                    {facilities.map((facility) => (
                      <option key={facility.id} value={facility.id}>
                        {facility.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Tipo de medição
                  <select
                    value={sensorForm.sensor_type}
                    onChange={(e) => setSensorForm((f) => ({ ...f, sensor_type: e.target.value as SensorType }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {Object.entries(SENSOR_TYPE_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  ID da Unidade Wialon
                  <input
                    type="number"
                    min={1}
                    required
                    value={sensorForm.wialon_unit_id}
                    onChange={(e) => setSensorForm((f) => ({ ...f, wialon_unit_id: e.target.value }))}
                    placeholder="Ex: 28451234"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  ID do Sensor Wialon
                  <input
                    type="number"
                    min={1}
                    required
                    value={sensorForm.wialon_sensor_id}
                    onChange={(e) => setSensorForm((f) => ({ ...f, wialon_sensor_id: e.target.value }))}
                    placeholder="Ex: 1"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Nome do sensor
                  <input
                    type="text"
                    required
                    value={sensorForm.sensor_name}
                    onChange={(e) => setSensorForm((f) => ({ ...f, sensor_name: e.target.value }))}
                    placeholder="Ex: Temp. Galpão 1"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Unidade de medida
                  <input
                    type="text"
                    value={sensorForm.unit_label}
                    onChange={(e) => setSensorForm((f) => ({ ...f, unit_label: e.target.value }))}
                    placeholder="Ex: °C, %, kWh, ppm"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Limite mínimo (opcional)
                  <input
                    type="number"
                    step="0.01"
                    value={sensorForm.min_threshold}
                    onChange={(e) => setSensorForm((f) => ({ ...f, min_threshold: e.target.value }))}
                    placeholder="Ex: 18"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Limite máximo (opcional)
                  <input
                    type="number"
                    step="0.01"
                    value={sensorForm.max_threshold}
                    onChange={(e) => setSensorForm((f) => ({ ...f, max_threshold: e.target.value }))}
                    placeholder="Ex: 32"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Observações
                <textarea
                  rows={2}
                  value={sensorForm.notes}
                  onChange={(e) => setSensorForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Localização exata no galpão, calibração..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              {sensorFormError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {sensorFormError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setSensorModalOpen(false)}
                  className="rounded-xl border border-[#E5E8E2] px-4 py-2.5 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSensor}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {savingSensor ? 'A guardar…' : editingMappingId ? 'Guardar alterações' : 'Associar sensor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Desassociar sensor do galpão"
        message="Tem certeza que deseja remover a associação deste sensor Wialon ao galpão?"
        confirmText="Remover"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDeleteMapping}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}