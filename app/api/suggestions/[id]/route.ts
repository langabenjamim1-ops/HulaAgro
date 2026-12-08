export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'
import { SUGGESTION_STATUSES, SUGGESTION_URGENCIES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const suggestionDate = cleanDate(body.suggestion_date)
    const suggestionType = cleanText(body.suggestion_type)
    const description = cleanText(body.description)
    const recommendedAction = cleanText(body.recommended_action)
    const urgency = cleanText(body.urgency)
    const status = cleanText(body.status)

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (suggestionDate) update.suggestion_date = suggestionDate
    if (suggestionType) update.suggestion_type = suggestionType
    if (description) update.description = description
    if (recommendedAction !== null || body.recommended_action === '' || body.recommended_action === null) {
      update.recommended_action = recommendedAction
    }
    if (urgency) {
      if (!(SUGGESTION_URGENCIES as readonly string[]).includes(urgency)) {
        return NextResponse.json({ error: 'Urgência inválida.' }, { status: 400 })
      }
      update.urgency = urgency
    }
    if (status) {
      if (!(SUGGESTION_STATUSES as readonly string[]).includes(status)) {
        return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
      }
      update.status = status
    }

    const { data, error } = await getAdmin()
      .from('suggestions')
      .update(update)
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Sugestão não encontrada.' }, { status: 404 })
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar sugestão.')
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
      .from('suggestions')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar sugestão.')
  }
}
