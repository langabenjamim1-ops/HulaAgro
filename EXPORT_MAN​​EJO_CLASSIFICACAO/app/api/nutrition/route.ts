export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { ownsBatch, ownsFacility } from '@/lib/farm-scope'

const SCHEMA_CODES = ['42P01', '42703']
const schemaHint = 'A tabela nutrition_records ainda não existe nesta base. Execute a migração 17_nutricao.sql no Supabase.'

// Registos de nutrição da quinta autenticada (nutrition_records.farm_id).
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const facilityId = cleanText(request.nextUrl.searchParams.get('facility_id'))
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const page = getApiPage(request)

    let query = getAdmin().from('nutrition_records').select('*').eq('farm_id', farmId)
    if (batchId) query = query.eq('batch_id', batchId)
    if (facilityId) query = query.eq('facility_id', facilityId)
    if (dateFrom) query = query.gte('record_date', dateFrom)
    query = query.order('record_date', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[nutrition] GET:', error)
      return bad(SCHEMA_CODES.includes(error.code || '') ? schemaHint : error.message, 500)
    }
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar os registos de nutrição')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const admin = getAdmin()

    const batchId = cleanText(body.batch_id)
    const facilityId = cleanText(body.facility_id)
    if (!batchId && !facilityId) return bad('Indique o lote ou o galpão.')
    if (batchId && !(await ownsBatch(admin, farmId, batchId))) return bad('Lote não encontrado.', 404)
    if (facilityId && !(await ownsFacility(admin, farmId, facilityId))) return bad('Galpão não encontrado.', 404)

    const consumption = toNumber(body.consumption_kg)
    const theoretical = toNumber(body.theoretical_consumption_kg)
    const perBird = toNumber(body.consumption_per_bird)
    if ([consumption, theoretical, perBird].some((v) => v !== null && v < 0)) return bad('Os consumos não podem ser negativos.')

    const { data, error } = await admin.from('nutrition_records').insert([{
      farm_id: farmId, batch_id: batchId, facility_id: facilityId,
      nutrition_phase: cleanText(body.nutrition_phase), silo_id: cleanText(body.silo_id), feed_type: cleanText(body.feed_type),
      consumption_kg: consumption, theoretical_consumption_kg: theoretical, consumption_per_bird: perBird,
      record_date: cleanDate(body.record_date) || todayISO(), status: cleanText(body.status), notes: cleanText(body.notes),
    }]).select().single()
    if (error) {
      console.error('[nutrition] POST:', error)
      return bad(SCHEMA_CODES.includes(error.code || '') ? schemaHint : error.message, 400)
    }
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar a nutrição')
  }
}
