export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { getWialonUnits } from '@/lib/wialon'

/** Galpões com o seu GPS: localização e estado da unidade Wialon associada. */
export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const { data: facilities, error } = await admin
      .from('facilities')
      .select('id, name, wialon_unit_id, wialon_unit_name')
      .eq('farm_id', farmId)
      .not('wialon_unit_id', 'is', null)
      .order('name', { ascending: true })

    if (error) {
      if (error.code === '42703') {
        return NextResponse.json({ ok: false, migrationRequired: true, error: 'Execute a migração 21_facility_gps_unit.sql no Supabase.', facilities: [] })
      }
      throw new Error(error.message)
    }
    if (!facilities?.length) return NextResponse.json({ ok: true, updatedAt: new Date().toISOString(), facilities: [] })

    const { resolved } = await resolveFarmWialonAccount(admin, farmId, 'environment')
    if (!resolved) {
      return NextResponse.json({ ok: false, error: 'Nenhuma conta Wialon de ambiência configurada para esta exploração.', facilities: [] })
    }

    const [units, sensorRows] = await Promise.all([
      getWialonUnits(undefined, { token: resolved.token, host: resolved.host }),
      admin.from('facility_sensors').select('facility_id').eq('farm_id', farmId),
    ])
    const sensorCounts = new Map<string, number>()
    for (const row of sensorRows.data ?? []) sensorCounts.set(String(row.facility_id), (sensorCounts.get(String(row.facility_id)) ?? 0) + 1)
    const byId = new Map(units.map((unit) => [unit.id, unit]))

    return NextResponse.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      facilities: facilities.map((facility) => {
        const unit = byId.get(Number(facility.wialon_unit_id))
        return {
          id: String(facility.id),
          name: String(facility.name),
          unitId: Number(facility.wialon_unit_id),
          unitName: unit?.name ?? facility.wialon_unit_name ?? null,
          unitFound: Boolean(unit),
          connected: unit?.connected ?? false,
          lastCommunication: unit?.lastCommunication ?? unit?.lastMessageTimestamp ?? 0,
          position: unit?.position ? { latitude: unit.position.latitude, longitude: unit.position.longitude } : null,
          sensorsCount: sensorCounts.get(String(facility.id)) ?? 0,
        }
      }),
    })
  } catch (error) {
    return failure(error, 'Falha ao consultar a localização dos galpões.')
  }
}