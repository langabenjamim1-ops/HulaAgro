export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, hrMigrationError, ownsEmployee } from '@/lib/hr/server'

export const TIME_BANK_TYPES = ['credit', 'debit'] as const
export const TIME_BANK_STATUSES = ['pending', 'approved', 'rejected'] as const

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin()
      .from('time_bank_records')
      .select('*, employee_records(id, employee_name, position)')
      .eq('farm_id', farmId)
      .order('record_date', { ascending: false })

    if (error) {
      return NextResponse.json({ error: hrMigrationError(error, 'time_bank_records') }, { status: 500 })
    }
    return NextResponse.json((data || []).map((row) => flattenEmployeeRef(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar banco de horas.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const recordDate = cleanDate(body.record_date) || todayISO()
    const entryType = cleanText(body.entry_type) || 'credit'
    const hours = toNumber(body.hours)
    const reason = cleanText(body.reason)
    const status = cleanText(body.status) || 'approved'
    const notes = cleanText(body.notes)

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
      .insert([{
        farm_id: farmId,
        employee_id: employeeId,
        record_date: recordDate,
        entry_type: entryType,
        hours,
        reason,
        status,
        notes,
      }])
      .select('*, employee_records(id, employee_name, position)')
      .single()

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'time_bank_records') }, { status: 500 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar horas.')
  }
}
