export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'
import { computeDeviationPct, DEVIATION_STATUSES } from '../route'

function flattenDeviation(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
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
    const deviationDate = cleanDate(body.deviation_date)
    const deviationType = cleanText(body.deviation_type)
    const expectedValue = toNumber(body.expected_value)
    const actualValue = toNumber(body.actual_value)
    const deviationPercentage = computeDeviationPct(expectedValue, actualValue, toNumber(body.deviation_percentage))
    const actionTaken = cleanText(body.action_taken)
    const status = cleanText(body.status) || 'open'

    if (!deviationDate || !deviationType) {
      return NextResponse.json({ error: 'Indique a data e o parâmetro do desvio.' }, { status: 400 })
    }
    if (!(DEVIATION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado de desvio inválido.' }, { status: 400 })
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
      .from('deviations')
      .update({
        batch_id: batchId,
        deviation_date: deviationDate,
        deviation_type: deviationType,
        expected_value: expectedValue,
        actual_value: actualValue,
        deviation_percentage: deviationPercentage,
        action_taken: actionTaken,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, batches(id, batch_code)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Desvio não encontrado.' }, { status: 404 })

    return NextResponse.json(flattenDeviation(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar o desvio.')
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
      .from('deviations')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar o desvio.')
  }
}
