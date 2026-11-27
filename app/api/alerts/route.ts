export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'
import { ownsFacility } from '@/lib/farm-scope'

// Alertas da quinta autenticada (alerts.farm_id).
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const facilityId = cleanText(request.nextUrl.searchParams.get('facility_id'))
    const alertType = cleanText(request.nextUrl.searchParams.get('alert_type')) || cleanText(request.nextUrl.searchParams.get('priority'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)

    let query = getAdmin().from('alerts').select('*').eq('farm_id', farmId)
    if (facilityId) query = query.eq('facility_id', facilityId)
    if (alertType) query = query.eq('alert_type', alertType)
    if (status) query = query.eq('status', status)
    query = query.order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[alerts] GET:', error)
      return bad(error.message, 500)
    }
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar os alertas')
  }
}

const ALERT_TYPES = ['critical', 'warning', 'info']

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')
    const admin = getAdmin()

    const title = cleanText(body.alert_title)
    const alertType = cleanText(body.alert_type) || 'info'
    const facilityId = cleanText(body.facility_id)
    if (!title) return bad('Indique o título do alerta.')
    if (!ALERT_TYPES.includes(alertType)) return bad('Tipo de alerta inválido.')
    if (facilityId && !(await ownsFacility(admin, farmId, facilityId))) return bad('Galpão não encontrado.', 404)

    const row: Record<string, unknown> = {
      farm_id: farmId, alert_type: alertType, alert_title: title,
      alert_message: cleanText(body.alert_message), status: 'active',
    }
    if (facilityId) row.facility_id = facilityId

    const { data, error } = await admin.from('alerts').insert([row]).select().single()
    if (error) {
      console.error('[alerts] POST:', error)
      return bad(error.message, 400)
    }
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao criar o alerta')
  }
}
