export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAdmin, toInt, toNumber } from '@/lib/batches/server'
import { recordWialonSensorReading, type MappedFacilitySensor } from '@/lib/environment/wialon-ingest'

async function parsePayload(request: NextRequest): Promise<Record<string, unknown> | unknown[]> {
  const contentType = request.headers.get('content-type') || ''
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const form = await request.formData()
    const obj: Record<string, unknown> = {}
    for (const [k, v] of form.entries()) obj[k] = v
    return obj
  }
  const json = await request.json().catch(() => ({}))
  return json as Record<string, unknown> | unknown[]
}

function parseTimestamp(raw: unknown): Date {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return new Date(raw > 1e12 ? raw : raw * 1000)
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw)
    if (Number.isFinite(n)) return new Date(n > 1e12 ? n : n * 1000)
    const d = new Date(raw)
    if (!Number.isNaN(d.getTime())) return d
  }
  return new Date()
}

export async function POST(request: NextRequest) {
  try {
    const body = await parsePayload(request)
    const bodyObj = !Array.isArray(body) ? body : {}

    const token =
      request.nextUrl.searchParams.get('token')?.trim() ||
      request.headers.get('x-wialon-ingest-token')?.trim() ||
      (typeof bodyObj.token === 'string' ? bodyObj.token.trim() : '')

    if (!token) {
      return NextResponse.json({ error: 'Token de receção Wialon em falta.' }, { status: 401 })
    }

    const admin = getAdmin()
    const { data: account, error: accErr } = await admin
      .from('wialon_accounts')
      .select('farm_id, is_active')
      .eq('ingest_secret', token)
      .maybeSingle()

    if (accErr) {
      return NextResponse.json({ error: accErr.message }, { status: 500 })
    }
    if (!account || !account.is_active) {
      return NextResponse.json({ error: 'Token de receção inválido ou conta inativa.' }, { status: 401 })
    }

    const farmId = account.farm_id as string
    const { data: mappingsData, error: mapErr } = await admin
      .from('facility_sensors')
      .select('*, facilities(id, name)')
      .eq('farm_id', farmId)
      .eq('is_active', true)

    if (mapErr) {
      return NextResponse.json({ error: mapErr.message }, { status: 500 })
    }

    const mappings: MappedFacilitySensor[] = (mappingsData || []).map((row) => {
      const r = row as Record<string, unknown>
      const fac = r.facilities as { name?: string } | null | undefined
      return {
        id: String(r.id),
        farm_id: String(r.farm_id),
        facility_id: String(r.facility_id),
        facility_name: fac?.name ?? null,
        wialon_unit_id: Number(r.wialon_unit_id),
        wialon_sensor_id: Number(r.wialon_sensor_id),
        sensor_name: String(r.sensor_name),
        sensor_type: String(r.sensor_type),
        unit_label: (r.unit_label as string | null) ?? null,
        min_threshold: r.min_threshold != null ? Number(r.min_threshold) : null,
        max_threshold: r.max_threshold != null ? Number(r.max_threshold) : null,
        is_active: Boolean(r.is_active),
      }
    })

    const items: Array<Record<string, unknown>> = Array.isArray(body)
      ? (body as Array<Record<string, unknown>>)
      : Array.isArray(bodyObj.readings)
        ? (bodyObj.readings as Array<Record<string, unknown>>)
        : [bodyObj]

    let recorded = 0
    let skipped = 0
    let alertsCreated = 0

    for (const item of items) {
      const unitId = toInt(item.unit_id ?? item.itemId ?? item.wialon_unit_id)
      const sensorId = toInt(item.sensor_id ?? item.sensorId ?? item.wialon_sensor_id)
      const when = parseTimestamp(item.time ?? item.timestamp ?? item.recorded_at)

      if (unitId && sensorId) {
        const value = toNumber(item.value ?? item.val)
        const mapping = mappings.find(
          (m) => m.wialon_unit_id === unitId && m.wialon_sensor_id === sensorId
        )
        if (!mapping || value === null) {
          skipped += 1
          continue
        }
        const res = await recordWialonSensorReading(admin, mapping, value, when, 'wialon_webhook')
        if (res.recorded) recorded += 1
        else skipped += 1
        if (res.alertCreated) alertsCreated += 1
        continue
      }

      // Formato alternativo por unidade + campos nomeados (ex: { unit_id, temperature, humidity })
      if (unitId) {
        const unitMappings = mappings.filter((m) => m.wialon_unit_id === unitId)
        for (const mapping of unitMappings) {
          const rawVal =
            mapping.sensor_type === 'temperature'
              ? item.temperature ?? item.temp
              : mapping.sensor_type === 'humidity'
                ? item.humidity ?? item.hum
                : mapping.sensor_type === 'energy'
                  ? item.energy_consumption ?? item.energy
                  : null
          const val = toNumber(rawVal)
          if (val === null) continue
          const res = await recordWialonSensorReading(admin, mapping, val, when, 'wialon_webhook')
          if (res.recorded) recorded += 1
          else skipped += 1
          if (res.alertCreated) alertsCreated += 1
        }
      } else {
        skipped += 1
      }
    }

    await admin
      .from('wialon_accounts')
      .update({ last_sync_at: new Date().toISOString() })
      .eq('farm_id', farmId)

    return NextResponse.json({
      ok: true,
      recorded,
      skipped,
      alerts_created: alertsCreated,
    })
  } catch (error) {
    console.error('[wialon/ingest] POST:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao processar receção Wialon.' },
      { status: 500 }
    )
  }
}
