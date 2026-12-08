export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'
import { PAYROLL_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const periodStart = cleanDate(body.pay_period_start)
    const periodEnd = cleanDate(body.pay_period_end)
    const baseSalary = toNumber(body.base_salary) ?? 0
    const bonuses = toNumber(body.bonuses) ?? 0
    const deductions = toNumber(body.deductions) ?? 0
    const netSalary = Math.round((baseSalary + bonuses - deductions) * 100) / 100
    const currency = (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3)
    const paymentDate = cleanDate(body.payment_date)
    const status = cleanText(body.status) || 'pending'

    if (!employeeId || !periodStart || !periodEnd) {
      return NextResponse.json({ error: 'Indique funcionário e período.' }, { status: 400 })
    }
    if (periodEnd < periodStart) {
      return NextResponse.json({ error: 'O fim do período não pode ser anterior ao início.' }, { status: 400 })
    }
    if (baseSalary < 0 || bonuses < 0 || deductions < 0) {
      return NextResponse.json({ error: 'Os valores salariais não podem ser negativos.' }, { status: 400 })
    }
    if (!(PAYROLL_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado de pagamento inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('payroll')
      .update({
        employee_id: employeeId,
        pay_period_start: periodStart,
        pay_period_end: periodEnd,
        base_salary: baseSalary,
        bonuses,
        deductions,
        net_salary: netSalary,
        currency,
        payment_date: paymentDate ?? (status === 'paid' ? todayISO() : null),
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, employee_records(id, employee_name, position)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Registo salarial não encontrado.' }, { status: 404 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar folha salarial.')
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
      .from('payroll')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo salarial.')
  }
}
