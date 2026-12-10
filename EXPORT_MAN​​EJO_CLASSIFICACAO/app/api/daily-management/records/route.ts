export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'

type DataRow = Record<string, unknown>
type Source = 'Manejo' | 'Produção' | 'Nutrição' | 'Ambiência'

function asDataRows(data: unknown): DataRow[] {
  if (!Array.isArray(data)) return []
  return data.filter((row): row is DataRow => typeof row === 'object' && row !== null && !Array.isArray(row))
}

function part(label: string, value: unknown, unit = ''): string | null {
  if (value === null || value === undefined || value === '') return null
  return `${label}: ${String(value)}${unit}`
}

function countPart(label: string, value: unknown, unit: string): string | null {
  const count = Number(value)
  return Number.isFinite(count) && count > 0 ? `${label}: ${count.toLocaleString('pt-MZ')}${unit}` : null
}

function normalize(source: Source, row: DataRow, facilityNames: Map<string, string>) {
  const sourceId = String(row.id ?? '')
  const batchId = row.batch_id ? String(row.batch_id) : null
  const facilityId = row.facility_id ? String(row.facility_id) : null
  const common = {
    id: `${source}:${sourceId}`,
    source,
    batch_id: batchId,
    facility_id: facilityId,
    facility_name: facilityId ? facilityNames.get(facilityId) ?? null : null,
    record_date: String(row.record_date ?? ''),
    created_at: String(row.created_at ?? ''),
    notes: cleanText(row.notes),
  }

  if (source === 'Manejo') {
    const summary = [
      countPart('Mortalidade', row.mortality_count, ' aves'),
      part('Água', row.water_consumption_liters, ' L'),
      part('Qualidade da água', row.water_quality_status),
      part('Peso médio', row.average_weight_grams, ' g'),
      part('Uniformidade', row.weight_uniformity, '%'),
      part('Atividade', row.bird_activity),
      part('Estado da ração', row.feed_consumption_status),
    ].filter(Boolean).join(' · ')
    return { ...common, summary: summary || 'Observação de manejo', details: common.notes }
  }

  if (source === 'Produção') {
    const weighing = row.record_kind === 'weighing'
    const summary = (weighing
      ? [part('Peso médio', row.average_weight, ' g'), part('Amostra', row.sample_size, ' aves')]
      : [
        part('Ovos', row.eggs_produced),
        part('Ovos partidos', row.eggs_broken),
        part('Ração', row.feed_consumption, ' kg'),
        part('Água', row.water_consumption, ' L'),
        countPart('Mortalidade', row.mortality_count, ' aves'),
      ]).filter(Boolean).join(' · ')
    return { ...common, summary: summary || 'Registo de produção', details: common.notes }
  }

  if (source === 'Nutrição') {
    const summary = [
      part('Consumo', row.consumption_kg, ' kg'),
      part('Consumo teórico', row.theoretical_consumption_kg, ' kg'),
      part('Ração', row.feed_type),
      part('Fase', row.nutrition_phase),
      part('Estado', row.status),
    ].filter(Boolean).join(' · ')
    return { ...common, summary: summary || 'Registo de nutrição', details: common.notes }
  }

  const summary = [
    part('Temperatura', row.temperature, ' °C'),
    part('Humidade', row.humidity, '%'),
    part('Ventilação', row.ventilation_status),
    part('Qualidade do ar', row.air_quality),
    part('Energia', row.energy_consumption, ' kWh'),
    part('Temperatura da água', row.water_temperature, ' °C'),
  ].filter(Boolean).join(' · ')
  return { ...common, summary: summary || 'Registo de ambiência', details: common.notes }
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()
    const params = request.nextUrl.searchParams
    const batchId = cleanText(params.get('batch_id'))
    const from = cleanDate(params.get('from'))
    const to = cleanDate(params.get('to'))
    if (from && to && from > to) return bad('A data inicial não pode ser posterior à data final.')

    const requestedPage = getApiPage(request) ?? { limit: 50, offset: 0 }
    if (requestedPage.offset > 2500) return bad('Reduza o período ou filtre por lote para consultar mais registos.')
    const take = requestedPage.offset + requestedPage.limit

    const makeQuery = (table: string, columns: string) => {
      let query = admin.from(table).select(columns).eq('farm_id', farmId)
      if (batchId) query = query.eq('batch_id', batchId)
      if (from) query = query.gte('record_date', from)
      if (to) query = query.lte('record_date', to)
      return query.order('record_date', { ascending: false }).order('created_at', { ascending: false }).range(0, take - 1)
    }

    const [managementRes, productionRes, nutritionRes, environmentRes, facilitiesRes] = await Promise.all([
      makeQuery('daily_management_records', 'id,batch_id,facility_id,record_date,mortality_count,water_consumption_liters,water_quality_status,average_weight_grams,weight_uniformity,bird_activity,feed_consumption_status,notes,created_at'),
      makeQuery('production_records', 'id,batch_id,record_date,record_kind,eggs_produced,eggs_broken,feed_consumption,water_consumption,mortality_count,average_weight,sample_size,notes,created_at'),
      makeQuery('nutrition_records', 'id,batch_id,facility_id,record_date,feed_type,nutrition_phase,consumption_kg,theoretical_consumption_kg,status,notes,created_at'),
      makeQuery('environmental_monitoring', 'id,batch_id,facility_id,record_date,temperature,humidity,ventilation_status,air_quality,energy_consumption,water_temperature,notes,created_at'),
      admin.from('facilities').select('id,name').eq('farm_id', farmId).limit(1000),
    ])

    const queryFailures = [
      { source: 'manejo', error: managementRes.error },
      { source: 'produção', error: productionRes.error },
      { source: 'nutrição', error: nutritionRes.error },
      { source: 'ambiência', error: environmentRes.error },
      { source: 'galpões', error: facilitiesRes.error },
    ]
    for (const result of queryFailures) {
      if (result.error) {
        console.error(`[daily-management/records] consulta de ${result.source} falhou:`, result.error)
        return NextResponse.json({ error: `Não foi possível carregar os registos de ${result.source}.` }, { status: 500 })
      }
    }

    const facilityNames = new Map<string, string>(asDataRows(facilitiesRes.data).map((row) => [String(row.id), String(row.name)]))
    const records = [
      ...asDataRows(managementRes.data).map((row) => normalize('Manejo', row, facilityNames)),
      ...asDataRows(productionRes.data).map((row) => normalize('Produção', row, facilityNames)),
      ...asDataRows(nutritionRes.data).map((row) => normalize('Nutrição', row, facilityNames)),
      ...asDataRows(environmentRes.data).map((row) => normalize('Ambiência', row, facilityNames)),
    ].sort((a, b) => b.record_date.localeCompare(a.record_date) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))

    return NextResponse.json(records.slice(requestedPage.offset, requestedPage.offset + requestedPage.limit))
  } catch (error) {
    return failure(error, 'Falha ao carregar os registos diários integrados')
  }
}
