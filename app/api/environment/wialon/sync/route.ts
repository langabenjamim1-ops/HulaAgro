export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin } from '@/lib/batches/server'
import { getWialonUnits } from '@/lib/wialon'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { recordWialonSensorReading, type MappedFacilitySensor } from '@/lib/environment/wialon-ingest'

export async function POST() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const [{ resolved }, mappingsRes] = await Promise.all([
      resolveFarmWialonAccount(admin, farmId),
      admin
        .from('facility_sensors')
        .select('*, facilities(id, name)')
        .eq('farm_id', farmId)
        .eq('is_active', true),
    ])

    if (!resolved) {
      return NextResponse.json(
        { error: 'Nenhuma conta Wialon configurada para sincronizar.' },
        { status: 400 }
      )
    }

    if (mappingsRes.error) {
      return NextResponse.json({ error: mappingsRes.error.message }, { status: 500 })
    }

    const mappings: MappedFacilitySensor[] = (mappingsRes.data || []).map((row) => {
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

    if (mappings.length === 0) {
      return NextResponse.json({
        ok: true,
        recorded: 0,
        skipped: 0,
        alerts_created: 0,
        message: 'Nenhum sensor associado a galpões para sincronizar.',
      })
    }

    const units = await getWialonUnits(undefined, {
      token: resolved.token,
      host: resolved.host,
    })

    const now = new Date()
    let recorded = 0
    let skipped = 0
    let alertsCreated = 0

    for (const mapping of mappings) {
      const unit = units.find((u) => u.id === mapping.wialon_unit_id)
      const sensor = unit?.sensors.find((s) => s.id === mapping.wialon_sensor_id)
      if (!sensor || typeof sensor.value !== 'number' || !Number.isFinite(sensor.value)) {
        skipped += 1
        continue
      }

      const res = await recordWialonSensorReading(admin, mapping, sensor.value, now, 'wialon_sync')
      if (res.recorded) recorded += 1
      else skipped += 1
      if (res.alertCreated) alertsCreated += 1
    }

    if (resolved.source === 'client') {
      await admin
        .from('wialon_accounts')
        .update({ last_sync_at: now.toISOString() })
        .eq('farm_id', farmId)
        .eq('account_purpose', 'environment')
    }

    return NextResponse.json({
      ok: true,
      recorded,
      skipped,
      alerts_created: alertsCreated,
      synced_at: now.toISOString(),
    })
  } catch (error) {
    return failure(error, 'Falha ao sincronizar sensores Wialon.')
  }
}
