export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'
import { cleanTime } from '../route'

function flattenMonitoring(row: Record<string, unknown>) {
  const batch = row.batches as
    | { id?: string; batch_code?: string; facility_id?: string | null; facility_location?: string | null }
    | null
    | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
    facility_id: batch?.facility_id ?? null,
    facility_location: batch?.facility_location ?? null,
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

    const batchId = cleanText(body.batch_id)
    const recordDate = cleanDate(body.record_date)
    const recordTime = cleanTime(body.record_time)
    const temperature = toNumber(body.temperature)
    const humidity = toNumber(body.humidity)
    const ventilationStatus = cleanText(body.ventilation_status)
    const airQuality = cleanText(body.air_quality)
    const energyConsumption = toNumber(body.energy_consumption)
    const waterTemperature = toNumber(body.water_temperature)
    const notes = cleanText(body.notes)

    if (!recordDate) {
      return NextResponse.json({ error: 'Indique a data da leitura.' }, { status: 400 })
    }
    if (humidity !== null && (humidity < 0 || humidity > 100)) {
      return NextResponse.json({ error: 'A humidade deve estar entre 0% e 100%.' }, { status: 400 })
    }
    if (energyConsumption !== null && energyConsumption < 0) {
      return NextResponse.json({ error: 'O consumo energético não pode ser negativo.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (batchId) {
      const { data: batch } = await admin
        .from('batches')
        .select('id')
        .eq('id', batchId)
        .eq('farm_id', farmId)
        .maybeSingle()
      if (!batch) {
        return NextResponse.json({ error: 'Lote inválido para esta exploração.' }, { status: 400 })
      }
    }

    const { data, error } = await admin
      .from('environmental_monitoring')
      .update({
        batch_id: batchId,
        record_date: recordDate,
        record_time: recordTime,
        temperature,
        humidity,
        ventilation_status: ventilationStatus,
        air_quality: airQuality,
        energy_consumption: energyConsumption,
        water_temperature: waterTemperature,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, batches(id, batch_code, facility_id, facility_location)')
      .maybeSingle()

    if (error) {
      console.error('[environmental-monitoring] PUT [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Registo ambiental não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(flattenMonitoring(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar registo ambiental.')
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

    const { error } = await admin
      .from('environmental_monitoring')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      console.error('[environmental-monitoring] DELETE [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo ambiental.')
  }
}
