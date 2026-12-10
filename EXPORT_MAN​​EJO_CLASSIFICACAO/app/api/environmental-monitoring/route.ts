export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'

const MONITORING_FIELDS: Record<string, string> = {
  ventilation: 'ventilation_status',
  temperature: 'temperature',
  humidity: 'humidity',
  energy: 'energy_consumption',
}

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

export function cleanTime(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) return trimmed.slice(0, 8)
  return null
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const monitoringType = cleanText(request.nextUrl.searchParams.get('type'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('environmental_monitoring')
      .select('*, batches(id, batch_code, facility_id, facility_location)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (monitoringType && monitoringType in MONITORING_FIELDS) {
      query = query.not(MONITORING_FIELDS[monitoringType], 'is', null)
    }

    query = query
      .order('record_date', { ascending: false })
      .order('record_time', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })

    query = page ? query.range(page.offset, page.offset + page.limit - 1) : query.limit(100)

    const { data, error } = await query
    if (error) {
      console.error('[environmental-monitoring] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenMonitoring(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar registos ambientais.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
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
      .insert([{
        farm_id: farmId,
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
      }])
      .select('*, batches(id, batch_code, facility_id, facility_location)')
      .single()

    if (error) {
      console.error('[environmental-monitoring] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(flattenMonitoring(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar leitura ambiental.')
  }
}
