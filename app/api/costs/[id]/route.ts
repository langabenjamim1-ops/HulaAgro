export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'
import { ownsBatch } from '@/lib/farm-scope'

type Ctx = { params: Promise<{ id: string }> }

// Todas as operações exigem que o custo pertença à quinta da sessão.
export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const { data, error } = await getAdmin().from('cost_records').select('*').eq('id', id).eq('farm_id', farmId).maybeSingle()
    if (error) return bad(error.message, 500)
    if (!data) return bad('Custo não encontrado.', 404)
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao carregar o custo')
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const admin = getAdmin()

    const update: Record<string, unknown> = {}
    if ('cost_type' in body) { const v = cleanText(body.cost_type); if (!v) return bad('Indique o tipo de custo.'); update.cost_type = v }
    if ('amount' in body) { const v = toNumber(body.amount); if (v === null || v < 0) return bad('O valor tem de ser um número igual ou maior que 0.'); update.amount = v }
    if ('description' in body) update.description = cleanText(body.description)
    if ('supplier_name' in body) update.supplier_name = cleanText(body.supplier_name)
    if ('notes' in body) update.notes = cleanText(body.notes)
    if ('currency' in body) update.currency = (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3)
    if ('record_date' in body) { const v = cleanDate(body.record_date); if (!v) return bad('Data inválida.'); update.record_date = v }
    if ('batch_id' in body) {
      const batchId = cleanText(body.batch_id)
      if (batchId && !(await ownsBatch(admin, farmId, batchId))) return bad('Lote não encontrado.', 404)
      update.batch_id = batchId
    }
    if (Object.keys(update).length === 0) return bad('Nada para atualizar.')

    const { data, error } = await admin.from('cost_records').update(update).eq('id', id).eq('farm_id', farmId).select('*, batches(id, batch_code)').maybeSingle()
    if (error) return bad(error.message, 400)
    if (!data) return bad('Custo não encontrado.', 404)
    const batch = (data as Record<string, unknown>).batches as { batch_code?: string } | null | undefined
    return NextResponse.json({ ...data, batch_code: batch?.batch_code ?? null })
  } catch (error) {
    return failure(error, 'Falha ao atualizar o custo')
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const { data, error } = await getAdmin().from('cost_records').delete().eq('id', id).eq('farm_id', farmId).select('id')
    if (error) return bad(error.message, 400)
    if (!data || data.length === 0) return bad('Custo não encontrado.', 404)
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar o custo')
  }
}
