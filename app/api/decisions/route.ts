export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'

export const DECISION_STATUSES = ['planned', 'implemented', 'evaluated'] as const

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin.from('decision_history').select('*').eq('farm_id', farmId)
    if (status && (DECISION_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }

    query = query.order('decision_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar histórico de decisões.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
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
      .insert([{
        farm_id: farmId,
        decision_date: decisionDate,
        decision_type: decisionType,
        description,
        reason,
        implemented_by: implementedBy,
        result,
        status,
      }])
      .select('*')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar decisão.')
  }
}
