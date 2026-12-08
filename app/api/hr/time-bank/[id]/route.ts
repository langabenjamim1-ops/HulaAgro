export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, hrMigrationError, ownsEmployee } from '@/lib/hr/server'
import { TIME_BANK_STATUSES, TIME_BANK_TYPES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const recordDate = cleanDate(body.record_date) || todayISO()
    const entryType = cleanText(body.entry_type) || 'credit'
    const hours = toNumber(body.hours)
    const status = cleanText(body.status) || 'approved'

    if (!employeeId) return NextResponse.json({ error: 'Selecione o funcionário.' }, { status: 400 })
    if (!(TIME_BANK_TYPES as readonly string[]).includes(entryType)) {
      return NextResponse.json({ error: 'Tipo de lançamento inválido.' }, { status: 400 })
    }
    if (hours === null || hours <= 0) {
      return NextResponse.json({ error: 'As horas devem ser maiores que 0.' }, { status: 400 })
    }
    if (!(TIME_BANK_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('time_bank_records')
      .update({
        employee_id: employeeId,
        record_date: recordDate,
        entry_type: entryType,
        hours,
        reason: cleanText(body.reason),
        status,
        notes: cleanText(body.notes),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, employee_records(id, employee_name, position)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'time_bank_records') }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Registo não encontrado.' }, { status: 404 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar banco de horas.')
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
      .from('time_bank_records')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'time_bank_records') }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo.')
  }
}
