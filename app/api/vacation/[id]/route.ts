export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'
import { VACATION_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const startDate = cleanDate(body.start_date)
    const endDate = cleanDate(body.end_date)
    const status = cleanText(body.status) || 'pending'
    const daysTaken = toInt(body.days_taken)
    const notes = cleanText(body.notes)

    if (!employeeId || !startDate || !endDate) {
      return NextResponse.json({ error: 'Indique o funcionário e as datas.' }, { status: 400 })
    }
    if (endDate < startDate) {
      return NextResponse.json({ error: 'A data de fim não pode ser anterior ao início.' }, { status: 400 })
    }
    if (!(VACATION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('vacation')
      .update({
        employee_id: employeeId,
        start_date: startDate,
        end_date: endDate,
        days_taken: daysTaken,
        status,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, employee_records(id, employee_name, position)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    if (!data) return NextResponse.json({ error: 'Registo não encontrado.' }, { status: 404 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar férias.')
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
      .from('vacation')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar férias.')
  }
}
