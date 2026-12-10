export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin, toInt, toNumber } from '@/lib/batches/server'
import { isMissingWialonTable, SENSOR_TYPES, wialonEnvDbError } from '@/lib/environment/wialon-farm'
import { bindFacilityGpsUnit } from '@/lib/environment/facility-gps'

function flattenSensor(row: Record<string, unknown>) {
  const facility = row.facilities as { id?: string; name?: string } | null | undefined
  return {
    ...row,
    facility_name: facility?.name ?? null,
  }
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const facilityId = cleanText(request.nextUrl.searchParams.get('facility_id'))
    const sensorType = cleanText(request.nextUrl.searchParams.get('sensor_type'))
    const admin = getAdmin()

    let query = admin
      .from('facility_sensors')
      .select('*, facilities(id, name)')
      .eq('farm_id', farmId)

    if (facilityId) query = query.eq('facility_id', facilityId)
    if (sensorType && (SENSOR_TYPES as readonly string[]).includes(sensorType)) {
      query = query.eq('sensor_type', sensorType)
    }

    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) {
      if (isMissingWialonTable(error)) {
        return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
      }
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenSensor(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar sensores dos galpões.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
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
    const notes = cleanText(body.notes)

    if (!facilityId) {
      return NextResponse.json({ error: 'Selecione o galpão.' }, { status: 400 })
    }
    if (!wialonUnitId || wialonUnitId <= 0) {
      return NextResponse.json({ error: 'Indique um ID de unidade Wialon válido.' }, { status: 400 })
    }
    if (!wialonSensorId || wialonSensorId <= 0) {
      return NextResponse.json({ error: 'Indique um ID de sensor Wialon válido.' }, { status: 400 })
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
      .insert([{
        farm_id: farmId,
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
        notes,
      }])
      .select('*, facilities(id, name)')
      .single()

    if (error) {
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }

    return NextResponse.json(flattenSensor(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao associar sensor ao galpão.')
  }
}