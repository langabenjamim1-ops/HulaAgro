export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { flattenEmployeeRef, hrMigrationError, ownsEmployee } from '@/lib/hr/server'
import { EVALUATION_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const evaluationDate = cleanDate(body.evaluation_date) || todayISO()
    const score = toNumber(body.score) ?? 0
    const status = cleanText(body.status) || 'completed'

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
      .update({
        employee_id: employeeId,
        evaluation_date: evaluationDate,
        period_label: cleanText(body.period_label),
        score,
        evaluator_name: cleanText(body.evaluator_name),
        strengths: cleanText(body.strengths),
        improvements: cleanText(body.improvements),
        status,
        notes: cleanText(body.notes),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, employee_records(id, employee_name, position)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'employee_evaluations') }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Avaliação não encontrada.' }, { status: 404 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar avaliação.')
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
      .from('employee_evaluations')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: hrMigrationError(error, 'employee_evaluations') }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar avaliação.')
  }
}
