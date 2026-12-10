'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ChevronLeft,
  Droplets,
  Fan,
  Plus,
  Search,
  Thermometer,
  Warehouse,
  Wifi,
  X,
  Zap,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { evaluateCriticalReading } from '@/lib/environment/thresholds'
import type { WialonSensor, WialonUnit } from '@/lib/wialon-types'

export type EnvironmentMetricKind = 'temperature' | 'humidity' | 'ventilation' | 'energy'

interface EnvironmentalRecord {
  id: string
  batch_id: string | null
  batch_code?: string | null
  facility_id?: string | null
  facility_location?: string | null
  record_date: string
  record_time?: string | null
  temperature?: number | null
  humidity?: number | null
  ventilation_status?: string | null
  air_quality?: string | null
  energy_consumption?: number | null
  water_temperature?: number | null
  source?: string | null
  notes?: string | null
}

interface BatchOption {
  id: string
  batch_code: string
  facility_id?: string | null
  facility_location?: string | null
}

interface FacilitySensorMapping {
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
}

interface FormState {
  batch_id: string
  record_date: string
  record_time: string
  temperature: string
  humidity: string
  ventilation_status: string
  air_quality: string
  energy_consumption: string
  water_temperature: string
  notes: string
}

const KIND_META: Record<
  EnvironmentMetricKind,
  {
    title: string
    description: string
    unit: string
    ventilationDefault?: string
  }
> = {
  temperature: {
    title: 'Temperatura',
    description: 'Registe e acompanhe a temperatura dos galpões, incluindo leituras dos sensores Wialon.',
    unit: '°C',
  },
  humidity: {
    title: 'Humidade',
    description: 'Acompanhe a humidade relativa e a qualidade do ar por lote e galpão.',
    unit: '%',
  },
  ventilation: {
    title: 'Ventilação',
    description: 'Registe o estado dos exaustores/ventilação e condições térmicas associadas.',
    unit: '',
    ventilationDefault: 'Ativa - Normal',
  },
  energy: {
    title: 'Energia',
    description: 'Registe e analise o consumo energético medido nos galpões da exploração.',
    unit: 'kWh',
  },
}

const VENTILATION_OPTIONS = [
  'Ativa - Normal',
  'Ativa - Máxima',
  'Ativa - Mínima',
  'Intermitente',
  'Desligada',
  'Manutenção',
]

const AIR_QUALITY_OPTIONS = ['Boa', 'Moderada', 'Elevada amónia / pó', 'Crítica']

function emptyForm(kind: EnvironmentMetricKind): FormState {
  const now = new Date()
  return {
    batch_id: '',
    record_date: now.toISOString().slice(0, 10),
    record_time: now.toTimeString().slice(0, 5),
    temperature: '',
    humidity: '',
    ventilation_status: kind === 'ventilation' ? 'Ativa - Normal' : '',
    air_quality: '',
    energy_consumption: '',
    water_temperature: '',
    notes: '',
  }
}

export default function EnvironmentMetricPage({ kind }: { kind: EnvironmentMetricKind }) {
  const meta = KIND_META[kind]
  const [records, setRecords] = useState<EnvironmentalRecord[]>([])
  const [batches, setBatches] = useState<BatchOption[]>([])
  const [wialonMappings, setWialonMappings] = useState<FacilitySensorMapping[]>([])
  const [wialonUnits, setWialonUnits] = useState<WialonUnit[]>([])

  const [loading, setLoading] = useState(true)
  const [syncingWialon, setSyncingWialon] = useState(false)
  const [syncNotice, setSyncNotice] = useState('')
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')
  const [batchFilter, setBatchFilter] = useState<string>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(() => emptyForm(kind))
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void Promise.all([fetchRecords(), fetchAuxiliaryData()])
    if (kind === 'temperature' || kind === 'humidity') {
      const timer = window.setInterval(() => {
        void fetchAuxiliaryData()
      }, 30000)
      return () => window.clearInterval(timer)
    }
  }, [kind])

  async function handleSyncWialonNow() {
    try {
      setSyncingWialon(true)
      setSyncNotice('')
      const response = await fetch('/api/environment/wialon/sync', { method: 'POST' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao sincronizar sensores Wialon.')
      invalidateClientData('/api/environmental-monitoring')
      await Promise.all([fetchRecords(), fetchAuxiliaryData()])
      setSyncNotice(`Sincronizado com Wialon: ${payload.recorded ?? 0} nova(s) leitura(s) registada(s).`)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao sincronizar com Wialon.')
    } finally {
      setSyncingWialon(false)
    }
  }

  async function fetchAuxiliaryData() {
    try {
      const [batchesRes, wialonRes] = await Promise.all([
        getClientJson<BatchOption[]>('/api/batches').catch(() => []),
        fetch('/api/environment/wialon/live', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ])
      if (Array.isArray(batchesRes)) {
        setBatches(
          batchesRes.map((b) => ({
            id: b.id,
            batch_code: b.batch_code,
            facility_id: b.facility_id ?? null,
            facility_location: b.facility_location ?? null,
          }))
        )
      }
      if (wialonRes) {
        const allMappings = Array.isArray(wialonRes.mappings) ? wialonRes.mappings : []
        setWialonMappings(allMappings.filter((m: FacilitySensorMapping) => m.sensor_type === kind))
        setWialonUnits(Array.isArray(wialonRes.units) ? wialonRes.units : [])
        if ((wialonRes.autoRecorded ?? 0) > 0 || (wialonRes.alertsCreated ?? 0) > 0) {
          invalidateClientData('/api/environmental-monitoring')
          invalidateClientData('/api/alerts')
          void fetchRecords()
          if ((wialonRes.alertsCreated ?? 0) > 0) {
            setSyncNotice(`Detetada leitura crítica: ${wialonRes.autoRecorded ?? 0} registo(s) gravado(s) e ${wialonRes.alertsCreated} alerta(s) crítico(s) gerado(s) automaticamente.`)
          }
        }
      }
    } catch {
      // Auxiliary lookups are non-blocking
    }
  }

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint(`/api/environmental-monitoring?type=${kind}`, offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os registos ambientais.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  const liveSensorByKey = useMemo(() => {
    const map = new Map<string, { unit: WialonUnit; sensor: WialonSensor }>()
    for (const unit of wialonUnits) {
      for (const sensor of unit.sensors) {
        map.set(`${unit.id}:${sensor.id}`, { unit, sensor })
      }
    }
    return map
  }, [wialonUnits])

  function openCreateModal(prefill?: {
    batchId?: string
    value?: number | string | null
    sensorLabel?: string
  }) {
    setEditingId(null)
    const next = emptyForm(kind)
    if (prefill?.batchId) next.batch_id = prefill.batchId
    if (prefill?.value != null && prefill.value !== '') {
      const val = String(prefill.value)
      if (kind === 'temperature') next.temperature = val
      else if (kind === 'humidity') next.humidity = val
      else if (kind === 'energy') next.energy_consumption = val
      else if (kind === 'ventilation') next.ventilation_status = val
    }
    if (prefill?.sensorLabel) {
      next.notes = `Leitura Wialon (${prefill.sensorLabel})`
    }
    setForm(next)
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const record = records.find((item) => item.id === id)
    if (!record) return
    setEditingId(id)
    setForm({
      batch_id: record.batch_id || '',
      record_date: record.record_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      record_time: record.record_time?.slice(0, 5) || '',
      temperature: record.temperature != null ? String(record.temperature) : '',
      humidity: record.humidity != null ? String(record.humidity) : '',
      ventilation_status: record.ventilation_status || '',
      air_quality: record.air_quality || '',
      energy_consumption: record.energy_consumption != null ? String(record.energy_consumption) : '',
      water_temperature: record.water_temperature != null ? String(record.water_temperature) : '',
      notes: record.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (kind === 'temperature' && !form.temperature.trim()) {
      setFormError('Indique o valor de temperatura (°C).')
      return
    }
    if (kind === 'humidity' && !form.humidity.trim()) {
      setFormError('Indique o valor de humidade (%).')
      return
    }
    if (kind === 'ventilation' && !form.ventilation_status.trim()) {
      setFormError('Indique o estado da ventilação.')
      return
    }
    if (kind === 'energy' && !form.energy_consumption.trim()) {
      setFormError('Indique o consumo energético (kWh).')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/environmental-monitoring/${editingId}` : '/api/environmental-monitoring'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: form.batch_id || null,
          record_date: form.record_date,
          record_time: form.record_time || null,
          temperature: form.temperature.trim() ? Number(form.temperature) : null,
          humidity: form.humidity.trim() ? Number(form.humidity) : null,
          ventilation_status: form.ventilation_status.trim() || null,
          air_quality: form.air_quality.trim() || null,
          energy_consumption: form.energy_consumption.trim() ? Number(form.energy_consumption) : null,
          water_temperature: form.water_temperature.trim() ? Number(form.water_temperature) : null,
          notes: form.notes.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar o registo ambiental.')
      }

      invalidateClientData('/api/environmental-monitoring')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar registo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/environmental-monitoring/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar registo ambiental.')
      invalidateClientData('/api/environmental-monitoring')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar registo.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((record) => {
      if (batchFilter !== 'all' && (record.batch_id || '') !== batchFilter) return false
      if (!q) return true
      return [
        record.batch_code,
        record.facility_location,
        record.ventilation_status,
        record.air_quality,
        record.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, batchFilter])

  const stats = useMemo(() => {
    const latest = records[0]
    if (kind === 'temperature') {
      const vals = records.map((r) => Number(r.temperature)).filter((n) => Number.isFinite(n))
      const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—'
      return {
        primaryLabel: 'Última leitura',
        primaryValue: latest?.temperature != null ? `${latest.temperature} °C` : '—',
        secondaryLabel: 'Média registada',
        secondaryValue: avg === '—' ? '—' : `${avg} °C`,
      }
    }
    if (kind === 'humidity') {
      const vals = records.map((r) => Number(r.humidity)).filter((n) => Number.isFinite(n))
      const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—'
      return {
        primaryLabel: 'Última humidade',
        primaryValue: latest?.humidity != null ? `${latest.humidity} %` : '—',
        secondaryLabel: 'Média registada',
        secondaryValue: avg === '—' ? '—' : `${avg} %`,
      }
    }
    if (kind === 'ventilation') {
      const active = records.filter((r) => /ativa/i.test(r.ventilation_status || '')).length
      return {
        primaryLabel: 'Último estado',
        primaryValue: latest?.ventilation_status || '—',
        secondaryLabel: 'Leituras ativas',
        secondaryValue: String(active),
      }
    }
    const vals = records.map((r) => Number(r.energy_consumption)).filter((n) => Number.isFinite(n))
    const total = vals.reduce((a, b) => a + b, 0)
    return {
      primaryLabel: 'Último registo',
      primaryValue: latest?.energy_consumption != null ? `${latest.energy_consumption} kWh` : '—',
      secondaryLabel: 'Total acumulado',
      secondaryValue: `${total.toLocaleString('pt-MZ', { maximumFractionDigits: 2 })} kWh`,
    }
  }, [records, kind])

  const columns = useMemo(() => {
    const baseStart = [
      {
        key: 'record_date',
        label: 'Data / Hora',
        render: (value: string, row: EnvironmentalRecord) => (
          <div>
            <p className="font-medium text-[#292F29]">
              {value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—'}
            </p>
            {row.record_time && <p className="text-xs text-[#737B72]">{row.record_time.slice(0, 5)}</p>}
          </div>
        ),
      },
      {
        key: 'batch_code',
        label: 'Lote / Galpão',
        render: (value: string | null, row: EnvironmentalRecord) => (
          <div>
            <p className="font-semibold text-[#292F29]">{value || 'Geral da exploração'}</p>
            {row.facility_location && <p className="text-xs text-[#737B72]">{row.facility_location}</p>}
          </div>
        ),
      },
    ]

    if (kind === 'temperature') {
      return [
        ...baseStart,
        {
          key: 'temperature',
          label: 'Temperatura',
          render: (v: number | null) => (v != null ? <strong className="text-[#292F29]">{v} °C</strong> : '—'),
        },
        { key: 'humidity', label: 'Humidade', render: (v: number | null) => (v != null ? `${v} %` : '—') },
        { key: 'ventilation_status', label: 'Ventilação' },
        {
          key: 'source',
          label: 'Origem',
          render: (v: string | null) => (
            <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              v === 'wialon_webhook' || v === 'wialon_sync'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}>
              {v === 'wialon_webhook' ? 'Wialon (Auto)' : v === 'wialon_sync' ? 'Wialon (Sync)' : 'Manual'}
            </span>
          ),
        },
        { key: 'notes', label: 'Observações' },
      ]
    }
    if (kind === 'humidity') {
      return [
        ...baseStart,
        {
          key: 'humidity',
          label: 'Humidade',
          render: (v: number | null) => (v != null ? <strong className="text-[#292F29]">{v} %</strong> : '—'),
        },
        { key: 'temperature', label: 'Temperatura', render: (v: number | null) => (v != null ? `${v} °C` : '—') },
        { key: 'air_quality', label: 'Qualidade do ar' },
        {
          key: 'source',
          label: 'Origem',
          render: (v: string | null) => (
            <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              v === 'wialon_webhook' || v === 'wialon_sync'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}>
              {v === 'wialon_webhook' ? 'Wialon (Auto)' : v === 'wialon_sync' ? 'Wialon (Sync)' : 'Manual'}
            </span>
          ),
        },
        { key: 'notes', label: 'Observações' },
      ]
    }
    if (kind === 'ventilation') {
      return [
        ...baseStart,
        {
          key: 'ventilation_status',
          label: 'Estado da ventilação',
          render: (v: string | null) => (v ? <strong className="text-[#292F29]">{v}</strong> : '—'),
        },
        { key: 'temperature', label: 'Temperatura', render: (v: number | null) => (v != null ? `${v} °C` : '—') },
        { key: 'humidity', label: 'Humidade', render: (v: number | null) => (v != null ? `${v} %` : '—') },
        { key: 'notes', label: 'Observações' },
      ]
    }
    return [
      ...baseStart,
      {
        key: 'energy_consumption',
        label: 'Consumo energético',
        render: (v: number | null) => (v != null ? <strong className="text-[#292F29]">{v} kWh</strong> : '—'),
      },
      { key: 'notes', label: 'Observações' },
    ]
  }, [kind])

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
          <PageHeader title={meta.title} description={meta.description} />
        </div>
        <div className="flex flex-wrap gap-2">
          {(kind === 'temperature' || kind === 'humidity') && (
            <button
              type="button"
              onClick={() => void handleSyncWialonNow()}
              disabled={syncingWialon}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:opacity-60"
            >
              <Wifi className="h-4 w-4" />
              {syncingWialon ? 'A sincronizar…' : 'Sincronizar Wialon'}
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreateModal()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              kind === 'temperature' || kind === 'humidity'
                ? 'border border-[#E5E8E2] bg-white text-[#292F29] hover:bg-[#EDF2E8]'
                : 'bg-primary text-white shadow-sm hover:bg-brand-hover'
            }`}
          >
            <Plus className="h-4 w-4" />
            {kind === 'temperature' || kind === 'humidity' ? 'Registo manual (opcional)' : 'Registar leitura'}
          </button>
        </div>
      </div>

      {(kind === 'temperature' || kind === 'humidity') && (
        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 sm:flex-row sm:items-center">
          <p>
            <strong>Receção automática Wialon:</strong> as leituras enviadas pelo Wialon (via Webhook ou sincronização) são gravadas automaticamente por galpão e geram alertas se saírem dos limites.
          </p>
          <Link href="/modules/environment/wialon" className="shrink-0 font-semibold text-emerald-800 underline">
            Configurar sensores / Webhook →
          </Link>
        </div>
      )}

      {syncNotice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {syncNotice}
        </div>
      )}

      {/* Navegação rápida para todas as áreas de Ambiência */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#737B72]">Áreas de Ambiência:</span>
        <Link href="/modules/environment/wialon" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
          <Wifi className="h-3.5 w-3.5 text-[#34472D]" />
          Sensores Wialon
        </Link>
        {kind !== 'temperature' && (
          <Link href="/modules/environment/temperature" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
            <Thermometer className="h-3.5 w-3.5 text-[#34472D]" />
            Temperatura
          </Link>
        )}
        {kind !== 'humidity' && (
          <Link href="/modules/environment/humidity" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
            <Droplets className="h-3.5 w-3.5 text-[#34472D]" />
            Humidade
          </Link>
        )}
        {kind !== 'ventilation' && (
          <Link href="/modules/environment/ventilation" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
            <Fan className="h-3.5 w-3.5 text-[#34472D]" />
            Ventilação
          </Link>
        )}
        {kind !== 'energy' && (
          <Link href="/modules/environment/energy" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 font-medium text-[#292F29] hover:bg-[#EDF2E8]">
            <Zap className="h-3.5 w-3.5 text-[#34472D]" />
            Energia
          </Link>
        )}
      </div>

      {/* Sensores Wialon associados a este tipo */}
      {wialonMappings.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#292F29]">Sensores Wialon ligados por galpão</h2>
            <Link href="/modules/environment/wialon" className="text-xs font-semibold text-brand-ink hover:underline">
              Gerir sensores →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wialonMappings.map((m) => {
              const live = liveSensorByKey.get(`${m.wialon_unit_id}:${m.wialon_sensor_id}`)
              const numericVal = live?.sensor.value != null && Number.isFinite(Number(live.sensor.value)) ? Number(live.sensor.value) : null
              const check = numericVal !== null ? evaluateCriticalReading(kind, numericVal, m.min_threshold, m.max_threshold) : null
              const isCritical = Boolean(check?.critical)
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-4 ${
                    isCritical ? 'border-[#C65353]/40 bg-[#FBF2F1]/50' : 'border-[#E5E8E2] bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#737B72]">
                      <Warehouse className="h-3 w-3 text-[#637C45]" />
                      {m.facility_name || 'Galpão'}
                    </span>
                    <p className="truncate text-sm font-semibold text-[#292F29]">{m.sensor_name}</p>
                    <p className="text-[11px] text-[#737B72]">
                      ID {m.wialon_unit_id}/{m.wialon_sensor_id}
                      {check && check.min !== null && check.max !== null ? ` · Limite ${check.min}–${check.max}${m.unit_label || meta.unit}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-semibold tabular-nums ${isCritical ? 'text-[#C65353]' : 'text-[#292F29]'}`}>
                      {live
                        ? live.sensor.formattedValue ?? (live.sensor.value == null ? '—' : String(live.sensor.value))
                        : '—'}
                      <span className="ml-1 text-xs font-medium text-[#737B72]">
                        {live?.sensor.unit || m.unit_label || meta.unit}
                      </span>
                    </p>
                    {numericVal !== null && (
                      <span
                        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isCritical ? 'bg-[#FBF2F1] text-[#C65353]' : 'bg-[#EDF2E8] text-[#34472D]'
                        }`}
                      >
                        {isCritical ? 'Crítico · alerta automático' : 'Monitorização automática'}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Total de registos</span>
            <Activity className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{records.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">{stats.primaryLabel}</p>
          <p className="mt-2 truncate text-2xl font-bold text-[#292F29]">{stats.primaryValue}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">{stats.secondaryLabel}</p>
          <p className="mt-2 truncate text-2xl font-bold text-[#34472D]">{stats.secondaryValue}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-[#737B72]">Sensores Wialon</p>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{wialonMappings.length}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-[20px] bg-white p-4 shadow-card md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por lote, galpão ou observações..."
            className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filtrar por lote"
          className="w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm text-[#292F29] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">Todos os lotes</option>
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.batch_code}
              {batch.facility_location ? ` (${batch.facility_location})` : ''}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <CRUDTable
        columns={columns}
        data={filteredRecords}
        onEdit={openEditModal}
        onDelete={(id) => setDeleteId(id)}
        loading={loading}
      />

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void fetchRecords(records.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E5E8E2] bg-white px-5 py-2 text-sm font-semibold text-[#737B72] transition-colors hover:bg-[#EDF2E8] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar leituras anteriores'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Leitura Ambiental */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">
                  {editingId ? `Editar leitura de ${meta.title.toLowerCase()}` : `Registar leitura de ${meta.title.toLowerCase()}`}
                </h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Associe a leitura a um lote/galpão para acompanhar o histórico ambiental.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-[#292F29]">
                  Data
                  <input
                    type="date"
                    required
                    value={form.record_date}
                    onChange={(e) => setForm((f) => ({ ...f, record_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Hora
                  <input
                    type="time"
                    value={form.record_time}
                    onChange={(e) => setForm((f) => ({ ...f, record_time: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Lote / Galpão
                  <select
                    value={form.batch_id}
                    onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Geral da exploração</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.batch_code}
                        {batch.facility_location ? ` (${batch.facility_location})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Temperatura (°C){kind === 'temperature' ? ' *' : ''}
                  <input
                    type="number"
                    step="0.1"
                    required={kind === 'temperature'}
                    value={form.temperature}
                    onChange={(e) => setForm((f) => ({ ...f, temperature: e.target.value }))}
                    placeholder="Ex: 26.5"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>

                <label className="block text-sm font-medium text-[#292F29]">
                  Humidade (%){kind === 'humidity' ? ' *' : ''}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    required={kind === 'humidity'}
                    value={form.humidity}
                    onChange={(e) => setForm((f) => ({ ...f, humidity: e.target.value }))}
                    placeholder="Ex: 62"
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-[#292F29]">
                  Estado da ventilação{kind === 'ventilation' ? ' *' : ''}
                  <select
                    required={kind === 'ventilation'}
                    value={form.ventilation_status}
                    onChange={(e) => setForm((f) => ({ ...f, ventilation_status: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Selecionar…</option>
                    {VENTILATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                {kind === 'energy' ? (
                  <label className="block text-sm font-medium text-[#292F29]">
                    Consumo energético (kWh) *
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={form.energy_consumption}
                      onChange={(e) => setForm((f) => ({ ...f, energy_consumption: e.target.value }))}
                      placeholder="Ex: 145.5"
                      className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </label>
                ) : (
                  <label className="block text-sm font-medium text-[#292F29]">
                    Qualidade do ar
                    <select
                      value={form.air_quality}
                      onChange={(e) => setForm((f) => ({ ...f, air_quality: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">Selecionar…</option>
                      {AIR_QUALITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <label className="block text-sm font-medium text-[#292F29]">
                Observações
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Ajustes nas cortinas, aquecedores, exaustores..."
                  className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E5E8E2] px-4 py-2.5 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar leitura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar leitura ambiental"
        message="Tem certeza que deseja eliminar este registo ambiental? Esta ação não pode ser desfeita."
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}
