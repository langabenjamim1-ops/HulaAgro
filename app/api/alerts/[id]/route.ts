export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'

const ALERT_TYPES = ['critical', 'warning', 'info'] as const
const ALERT_STATUSES = ['active', 'acknowledged', 'resolved'] as const

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')

    const title = cleanText(body.alert_title)
    const alertType = cleanText(body.alert_type)
    const alertMessage = cleanText(body.alert_message)
    const status = cleanText(body.status)

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (title !== null) update.alert_title = title
    if (alertMessage !== null || body.alert_message === null || body.alert_message === '') {
      update.alert_message = alertMessage
    }
    if (alertType !== null) {
      if (!(ALERT_TYPES as readonly string[]).includes(alertType)) return bad('Tipo de alerta inválido.')
      update.alert_type = alertType
    }
    if (status !== null) {
      if (!(ALERT_STATUSES as readonly string[]).includes(status)) return bad('Estado de alerta inválido.')
      update.status = status
    }

    const { data, error } = await getAdmin()
      .from('alerts')
      .update(update)
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return bad(error.message, 500)
    if (!data) return bad('Alerta não encontrado.', 404)
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar o alerta.')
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
      .from('alerts')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return bad(error.message, 500)
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar o alerta.')
  }
}
