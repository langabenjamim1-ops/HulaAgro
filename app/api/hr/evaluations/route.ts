export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, hrMigrationError, ownsEmployee } from '@/lib/hr/server'

export const EVALUATION_STATUSES = ['draft', 'completed', 'acknowledged'] as const

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin()
      .from('employee_evaluations')
      .select('*, employee_records(id, employee_name, position)')
      .eq('farm_id', farmId)
      .order('evaluation_date', { ascending: false })

    if (error) {
      return NextResponse.json({ error: hrMigrationError(error, 'employee_evaluations') }, { status: 500 })
    }
    return NextResponse.json((data || []).map((row) => flattenEmployeeRef(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar avaliações.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const evaluationDate = cleanDate(body.evaluation_date) || todayISO()
    const periodLabel = cleanText(body.period_label)
    const score = toNumber(body.score) ?? 0
    const evaluatorName = cleanText(body.evaluator_name)
    const strengths = cleanText(body.strengths)
    const improvements = cleanText(body.improvements)
    const status = cleanText(body.status) || 'completed'
    const notes = cleanText(body.notes)

    if (!employeeId) return NextResponse.json({ error: 'Selecione o funcionário.' }, { status: 400 })
    if (score < 0 || score > 10) return NextResponse.json({ error: 'A pontuação deve estar entre 0 e 10.' }, { status: 400 })
    if (!(EVALUATION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('employee_evaluations')
      .insert([{
        farm_id: farmId,
        employee_id: employeeId,
        evaluation_date: evaluationDate,
        period_label: periodLabel,
        score,
        evaluator_name: evaluatorName,
        strengths,
        improvements,
        status,
        notes,
      }])
      .select('*, employee_records(id, employee_name, position)')
      .single()

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'employee_evaluations') }, { status: 500 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar avaliação.')
  }
}
