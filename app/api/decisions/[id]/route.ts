export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'
import { DECISION_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const decisionDate = cleanDate(body.decision_date) || new Date().toISOString().slice(0, 10)
    const decisionType = cleanText(body.decision_type) || 'Ajuste operacional'
    const description = cleanText(body.description)
    const reason = cleanText(body.reason)
    const implementedBy = cleanText(body.implemented_by)
    const result = cleanText(body.result)
    const status = cleanText(body.status) || 'implemented'

    if (!description) {
      return NextResponse.json({ error: 'Indique a descrição da decisão.' }, { status: 400 })
    }
    if (!(DECISION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado da decisão inválido.' }, { status: 400 })
    }

    const { data, error } = await getAdmin()
      .from('decision_history')
      .update({
        decision_date: decisionDate,
        decision_type: decisionType,
        description,
        reason,
        implemented_by: implementedBy,
        result,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Decisão não encontrada.' }, { status: 404 })
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar decisão.')
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const { error } = await getAdmin()
      .from('decision_history')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar decisão.')
  }
}
