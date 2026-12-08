export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'

export const PAYROLL_STATUSES = ['pending', 'paid', 'cancelled'] as const

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin()
      .from('payroll')
      .select('*, employee_records(id, employee_name, position)')
      .eq('farm_id', farmId)
      .order('pay_period_end', { ascending: false })

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json((data || []).map((row) => flattenEmployeeRef(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar folha salarial.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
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

    if (!employeeId) return NextResponse.json({ error: 'Selecione o funcionário.' }, { status: 400 })
    if (!periodStart || !periodEnd) return NextResponse.json({ error: 'Indique o período de pagamento.' }, { status: 400 })
    if (periodEnd < periodStart) return NextResponse.json({ error: 'O fim do período não pode ser anterior ao início.' }, { status: 400 })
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
      .insert([{
        farm_id: farmId,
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
      }])
      .select('*, employee_records(id, employee_name, position)')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    const empName = (data as { employee_records?: { employee_name?: string } }).employee_records?.employee_name || 'Funcionário'
    if (body.record_in_costs === true && netSalary > 0) {
      await admin.from('cost_records').insert([{
        farm_id: farmId,
        record_date: paymentDate || todayISO(),
        cost_type: 'labor',
        description: `Salário: ${empName} (${periodStart} a ${periodEnd})`,
        amount: netSalary,
        currency,
      }])
    }

    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar folha salarial.')
  }
}
