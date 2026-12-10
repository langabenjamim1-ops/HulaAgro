export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin } from '@/lib/batches/server'
import { getWialonUnits } from '@/lib/wialon'
import { isMissingWialonTable, resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { recordWialonSensorReading, type MappedFacilitySensor } from '@/lib/environment/wialon-ingest'

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const [{ resolved, migrationRequired }, sensorsRes] = await Promise.all([
      resolveFarmWialonAccount(admin, farmId),
      admin
        .from('facility_sensors')
        .select('*, facilities(id, name)')
        .eq('farm_id', farmId)
        .order('created_at', { ascending: false }),
    ])

    const mappings = (sensorsRes.data || []).map((row) => {
      const facility = (row as Record<string, unknown>).facilities as { name?: string } | null | undefined
      return {
        ...(row as Record<string, unknown>),
        facility_name: facility?.name ?? null,
      }
    })
    const tableMissing = migrationRequired || isMissingWialonTable(sensorsRes.error)

    if (!resolved) {
      return NextResponse.json({
        ok: false,
        source: null,
        accountLabel: null,
        apiHost: null,
        migrationRequired: tableMissing,
        error: 'Nenhuma conta Wialon configurada para esta exploração. Clique em "Configurar conta Wialon" para ligar a conta do cliente.',
        units: [],
        mappings,
      })
    }

    try {
      const units = await getWialonUnits(undefined, {
        token: resolved.token,
        host: resolved.host,
      })

      const now = new Date()
      let autoRecorded = 0
      let alertsCreated = 0

      for (const raw of mappings) {
        const r = raw as Record<string, unknown>
        if (!r.is_active) continue
        const mapping: MappedFacilitySensor = {
          id: String(r.id),
          farm_id: String(r.farm_id),
          facility_id: String(r.facility_id),
          facility_name: (r.facility_name as string | null) ?? null,
          wialon_unit_id: Number(r.wialon_unit_id),
          wialon_sensor_id: Number(r.wialon_sensor_id),
          sensor_name: String(r.sensor_name),
          sensor_type: String(r.sensor_type),
          unit_label: (r.unit_label as string | null) ?? null,
          min_threshold: r.min_threshold != null ? Number(r.min_threshold) : null,
          max_threshold: r.max_threshold != null ? Number(r.max_threshold) : null,
          is_active: Boolean(r.is_active),
        }
        const unit = units.find((u) => u.id === mapping.wialon_unit_id)
        const sensor = unit?.sensors.find((s) => s.id === mapping.wialon_sensor_id)
        if (!sensor || typeof sensor.value !== 'number' || !Number.isFinite(sensor.value)) continue
        try {
          const res = await recordWialonSensorReading(admin, mapping, sensor.value, now, 'wialon_sync', { minIntervalMinutes: 15 })
          if (res.recorded) autoRecorded += 1
          if (res.alertCreated) alertsCreated += 1
        } catch {
          // Não bloqueia a resposta ao vivo se uma gravação falhar
        }
      }

      if (resolved.source === 'client' && !tableMissing) {
        await admin
          .from('wialon_accounts')
          .update({ last_sync_at: now.toISOString() })
          .eq('farm_id', farmId)
          .eq('account_purpose', 'environment')
      }

      return NextResponse.json({
        ok: true,
        source: resolved.source,
        accountLabel: resolved.accountLabel,
        apiHost: resolved.host,
        migrationRequired: tableMissing,
        updatedAt: now.toISOString(),
        autoRecorded,
        alertsCreated,
        units,
        mappings,
      })
    } catch (wialonErr) {
      return NextResponse.json({
        ok: false,
        source: resolved.source,
        accountLabel: resolved.accountLabel,
        apiHost: resolved.host,
        migrationRequired: tableMissing,
        error: wialonErr instanceof Error ? wialonErr.message : 'Falha ao consultar o Wialon.',
        units: [],
        mappings,
      })
    }
  } catch (error) {
    return failure(error, 'Falha ao consultar sensores Wialon.')
  }
}
