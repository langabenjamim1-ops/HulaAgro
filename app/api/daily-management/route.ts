export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, failure, getAdmin } from '@/lib/batches/server'
import { bad } from '@/lib/batches/records'

function managementDbMessage(error: { code?: string; message: string }) {
  if (error.code === '42703' || error.code === '42P01') return `A estrutura de Manejo diário está incompleta na base de dados. (${error.message})`
  if (error.code === '23514') return 'Os valores do registo de manejo não são válidos.'
  return error.message
}

// Lista os registos de manejo da quinta autenticada. Erros aparecem como erros (já não devolve lista vazia sem avisar).
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = request.nextUrl.searchParams.get('batch_id')
    const facilityId = request.nextUrl.searchParams.get('facility_id')
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const page = getApiPage(request)

    let query = getAdmin()
      .from('daily_management_records')
      .select('*')
      .eq('farm_id', farmId)
      .order('record_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (batchId) query = query.eq('batch_id', batchId)
    if (facilityId) query = query.eq('facility_id', facilityId)
    if (dateFrom) query = query.gte('record_date', dateFrom)
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[daily-management] GET:', error)
      return bad(managementDbMessage(error), 500)
    }
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar os registos de manejo')
  }
}

// O registo diário passou a ser feito num único sítio: o módulo Produção (/api/production).
// Esta rota fica só para leitura do histórico antigo; gravar aqui criava dados duplicados
// (água e peso existiam também em production_records). 410 = removido de propósito.
export async function POST() {
  return bad('O registo diário é feito no módulo Produção. Este endpoint já não aceita novos registos.', 410)
}
