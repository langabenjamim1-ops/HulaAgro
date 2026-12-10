export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin, toInt, toNumber } from '@/lib/batches/server'
import { SENSOR_TYPES, wialonEnvDbError } from '@/lib/environment/wialon-farm'
import { bindFacilityGpsUnit, releaseFacilityGpsIfEmpty } from '@/lib/environment/facility-gps'

function flattenSensor(row: Record<string, unknown>) {
  const facility = row.facilities as { id?: string; name?: string } | null | undefined
  return {
    ...row,
    facility_name: facility?.name ?? null,
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const facilityId = cleanText(body.facility_id)
    const wialonUnitId = toInt(body.wialon_unit_id)
    const wialonUnitName = cleanText(body.wialon_unit_name)
    const wialonSensorId = toInt(body.wialon_sensor_id)
    const sensorName = cleanText(body.sensor_name)
    const sensorType = cleanText(body.sensor_type) || 'temperature'
    const parameterName = cleanText(body.parameter_name)
    const unitLabel = cleanText(body.unit_label)
    const minThreshold = toNumber(body.min_threshold)
    const maxThreshold = toNumber(body.max_threshold)
    const isActive = body.is_active !== false
    const notes = cleanText(body.notes)

    if (!facilityId) {
      return NextResponse.json({ error: 'Selecione o galpão.' }, { status: 400 })
    }
    if (!wialonUnitId || wialonUnitId <= 0 || !wialonSensorId || wialonSensorId <= 0) {
      return NextResponse.json({ error: 'Indique IDs válidos de unidade e sensor Wialon.' }, { status: 400 })
    }
    if (!sensorName) {
      return NextResponse.json({ error: 'Indique o nome do sensor.' }, { status: 400 })
    }
    if (!(SENSOR_TYPES as readonly string[]).includes(sensorType)) {
      return NextResponse.json({ error: 'Tipo de sensor inválido.' }, { status: 400 })
    }
    if (minThreshold !== null && maxThreshold !== null && minThreshold > maxThreshold) {
      return NextResponse.json({ error: 'O limite mínimo não pode ser maior que o limite máximo.' }, { status: 400 })
    }

    const admin = getAdmin()
    const { data: facility } = await admin
      .from('facilities')
      .select('id')
      .eq('id', facilityId)
      .eq('farm_id', farmId)
      .maybeSingle()

    if (!facility) {
      return NextResponse.json({ error: 'Galpão inválido para esta exploração.' }, { status: 400 })
    }

    const binding = await bindFacilityGpsUnit(admin, farmId, facilityId, wialonUnitId, wialonUnitName)
    if (!binding.ok) {
      return NextResponse.json({ error: binding.error }, { status: 400 })
    }

    const { data, error } = await admin
      .from('facility_sensors')
      .update({
        facility_id: facilityId,
        wialon_unit_id: wialonUnitId,
        wialon_unit_name: wialonUnitName,
        wialon_sensor_id: wialonSensorId,
        sensor_name: sensorName,
        sensor_type: sensorType,
        parameter_name: parameterName,
        unit_label: unitLabel,
        min_threshold: minThreshold,
        max_threshold: maxThreshold,
        is_active: isActive,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, facilities(id, name)')
      .maybeSingle()

    if (error) {
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Associação de sensor não encontrada.' }, { status: 404 })
    }

    return NextResponse.json(flattenSensor(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar sensor do galpão.')
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const admin = getAdmin()

    const { data: existing } = await admin
      .from('facility_sensors')
      .select('facility_id')
      .eq('id', id)
      .eq('farm_id', farmId)
      .maybeSingle()

    const { error } = await admin
      .from('facility_sensors')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }

    if (existing?.facility_id) await releaseFacilityGpsIfEmpty(admin, farmId, String(existing.facility_id))
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao remover associação do sensor.')
  }
}