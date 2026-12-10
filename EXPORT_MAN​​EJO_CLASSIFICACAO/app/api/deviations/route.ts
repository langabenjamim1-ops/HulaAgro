export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'

export const DEVIATION_STATUSES = ['open', 'investigating', 'resolved'] as const

function flattenDeviation(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
  }
}

export function computeDeviationPct(expected: number | null, actual: number | null, provided: number | null) {
  if (provided !== null) return provided
  if (expected !== null && actual !== null && expected !== 0) {
    return Math.round(((actual - expected) / Math.abs(expected)) * 10000) / 100
  }
  return null
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('deviations')
      .select('*, batches(id, batch_code)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (status && (DEVIATION_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }

    query = query.order('deviation_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[deviations] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenDeviation(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Não foi possível carregar os desvios.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const batchId = cleanText(body.batch_id)
    const deviationDate = cleanDate(body.deviation_date)
    const deviationType = cleanText(body.deviation_type)
    const expectedValue = toNumber(body.expected_value)
    const actualValue = toNumber(body.actual_value)
    const deviationPercentage = computeDeviationPct(expectedValue, actualValue, toNumber(body.deviation_percentage))
    const actionTaken = cleanText(body.action_taken)
    const status = cleanText(body.status) || 'open'

    if (!deviationDate) {
      return NextResponse.json({ error: 'Indique a data do desvio.' }, { status: 400 })
    }
    if (!deviationType) {
      return NextResponse.json({ error: 'Indique o parâmetro ou tipo de desvio.' }, { status: 400 })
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
      .insert([{
        farm_id: farmId,
        batch_id: batchId,
        deviation_date: deviationDate,
        deviation_type: deviationType,
        expected_value: expectedValue,
        actual_value: actualValue,
        deviation_percentage: deviationPercentage,
        action_taken: actionTaken,
        status,
      }])
      .select('*, batches(id, batch_code)')
      .single()

    if (error) {
      console.error('[deviations] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(flattenDeviation(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Não foi possível guardar o desvio.')
  }
}
