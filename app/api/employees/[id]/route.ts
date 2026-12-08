export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'
import { EMPLOYMENT_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeName = cleanText(body.employee_name)
    const salaryBase = toNumber(body.salary_base) ?? 0
    const employmentStatus = cleanText(body.employment_status) || 'active'

    if (!employeeName) {
      return NextResponse.json({ error: 'Indique o nome do funcionário.' }, { status: 400 })
    }
    if (salaryBase < 0) {
      return NextResponse.json({ error: 'O salário base não pode ser negativo.' }, { status: 400 })
    }
    if (!(EMPLOYMENT_STATUSES as readonly string[]).includes(employmentStatus)) {
      return NextResponse.json({ error: 'Estado laboral inválido.' }, { status: 400 })
    }

    const { data, error } = await getAdmin()
      .from('employee_records')
      .update({
        employee_name: employeeName,
        employee_id: cleanText(body.employee_id),
        position: cleanText(body.position),
        hire_date: cleanDate(body.hire_date),
        phone: cleanText(body.phone),
        email: cleanText(body.email),
        salary_base: salaryBase,
        currency: (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3),
        employment_status: employmentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Funcionário não encontrado.' }, { status: 404 })
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar funcionário.')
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
      .from('employee_records')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar funcionário.')
  }
}
