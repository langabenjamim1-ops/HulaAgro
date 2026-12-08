export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { ownsBatch } from '@/lib/farm-scope'

function flattenCost(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
  }
}

// Custos da quinta autenticada. O farm_id vem sempre da sessão, nunca do pedido.
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const costType = cleanText(request.nextUrl.searchParams.get('cost_type'))
    const costGroup = cleanText(request.nextUrl.searchParams.get('cost_group'))
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const page = getApiPage(request)

    let query = getAdmin().from('cost_records').select('*, batches(id, batch_code)').eq('farm_id', farmId)
    if (costType) query = query.eq('cost_type', costType)
    else if (costGroup === 'operational') {
      query = query.in('cost_type', [
        'operational',
        'cleaning',
        'bedding',
        'fuel_supplies',
        'deliveries',
        'packaging',
        'utilities',
        'labor',
        'maintenance',
        'other',
      ])
    }
    if (batchId) query = query.eq('batch_id', batchId)
    if (dateFrom) query = query.gte('record_date', dateFrom)
    query = query.order('record_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[costs] GET:', error)
      return bad(error.message, 500)
    }
    return NextResponse.json((data || []).map((row) => flattenCost(row as Record<string, unknown>)))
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
      notes: cleanText(body.notes),
      record_date: cleanDate(body.record_date) || todayISO(),
    }]).select('*, batches(id, batch_code)').single()
    if (error) {
      console.error('[costs] POST:', error)
      return bad(error.message, 400)
    }
    return NextResponse.json(flattenCost(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar o custo')
  }
}
