export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'
import { CONTRACT_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const contractType = cleanText(body.contract_type)
    const startDate = cleanDate(body.start_date)
    const endDate = cleanDate(body.end_date)
    const contractTerms = cleanText(body.contract_terms)
    const status = cleanText(body.status) || 'active'

    if (!employeeId || !contractType || !startDate) {
      return NextResponse.json({ error: 'Indique funcionário, tipo e data de início.' }, { status: 400 })
    }
    if (endDate && endDate < startDate) {
      return NextResponse.json({ error: 'A data de término não pode ser anterior ao início.' }, { status: 400 })
    }
    if (!(CONTRACT_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado do contrato inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (!(await ownsEmployee(admin, farmId, employeeId))) {
      return NextResponse.json({ error: 'Funcionário inválido para esta exploração.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('contracts')
      .update({
        employee_id: employeeId,
        contract_type: contractType,
        start_date: startDate,
        end_date: endDate,
        contract_terms: contractTerms,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, employee_records(id, employee_name, position)')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Contrato não encontrado.' }, { status: 404 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar contrato.')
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
      .from('contracts')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar contrato.')
  }
}
