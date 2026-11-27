export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { ownsBatch } from '@/lib/farm-scope'

// Custos da quinta autenticada. O farm_id vem sempre da sessão, nunca do pedido.
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const costType = cleanText(request.nextUrl.searchParams.get('cost_type'))
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const page = getApiPage(request)

    let query = getAdmin().from('cost_records').select('*').eq('farm_id', farmId)
    if (costType) query = query.eq('cost_type', costType)
    if (batchId) query = query.eq('batch_id', batchId)
    if (dateFrom) query = query.gte('record_date', dateFrom)
    query = query.order('record_date', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[costs] GET:', error)
      return bad(error.message, 500)
    }
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar os custos')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const admin = getAdmin()

    const costType = cleanText(body.cost_type)
    const amount = toNumber(body.amount)
    const batchId = cleanText(body.batch_id)
    if (!costType) return bad('Indique o tipo de custo.')
    if (amount === null || amount < 0) return bad('O valor tem de ser um número igual ou maior que 0.')
    if (batchId && !(await ownsBatch(admin, farmId, batchId))) return bad('Lote não encontrado.', 404)

    const { data, error } = await admin.from('cost_records').insert([{
      farm_id: farmId,
      batch_id: batchId,
      cost_type: costType,
      description: cleanText(body.description),
      amount,
      currency: (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3),
      supplier_name: cleanText(body.supplier_name),
      record_date: cleanDate(body.record_date) || todayISO(),
    }]).select().single()
    if (error) {
      console.error('[costs] POST:', error)
      return bad(error.message, 400)
    }
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar o custo')
  }
}
