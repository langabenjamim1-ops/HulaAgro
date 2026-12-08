export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'

export const VACATION_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin()
      .from('vacation')
      .select('*, employee_records(id, employee_name, position)')
      .eq('farm_id', farmId)
      .order('start_date', { ascending: false })

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json((data || []).map((row) => flattenEmployeeRef(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar férias.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const startDate = cleanDate(body.start_date)
    const endDate = cleanDate(body.end_date)
    const status = cleanText(body.status) || 'pending'
    const daysTaken = toInt(body.days_taken)
    const notes = cleanText(body.notes)

    if (!employeeId) return NextResponse.json({ error: 'Selecione o funcionário.' }, { status: 400 })
    if (!startDate || !endDate) return NextResponse.json({ error: 'Indique as datas de início e fim.' }, { status: 400 })
    if (endDate < startDate) return NextResponse.json({ error: 'A data de fim não pode ser anterior ao início.' }, { status: 400 })
    if (!(VACATION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const computedDays =
      daysTaken !== null
        ? daysTaken
        : Math.max(1, Math.floor((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1)

    const { data, error } = await admin
      .from('vacation')
      .insert([{
        farm_id: farmId,
        employee_id: employeeId,
        start_date: startDate,
        end_date: endDate,
        days_taken: computedDays,
        status,
        notes,
      }])
      .select('*, employee_records(id, employee_name, position)')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Não foi possível registar as férias.')
  }
}
