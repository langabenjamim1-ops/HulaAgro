export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'
import { flattenEmployeeRef, ownsEmployee } from '@/lib/hr/server'

export const CONTRACT_STATUSES = ['active', 'expired', 'terminated', 'draft'] as const

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin()
      .from('contracts')
      .select('*, employee_records(id, employee_name, position)')
      .eq('farm_id', farmId)
      .order('start_date', { ascending: false })

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json((data || []).map((row) => flattenEmployeeRef(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar contratos.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const employeeId = cleanText(body.employee_id)
    const contractType = cleanText(body.contract_type)
    const startDate = cleanDate(body.start_date)
    const endDate = cleanDate(body.end_date)
    const contractTerms = cleanText(body.contract_terms)
    const status = cleanText(body.status) || 'active'

    if (!employeeId) return NextResponse.json({ error: 'Selecione o funcionário.' }, { status: 400 })
    if (!contractType) return NextResponse.json({ error: 'Indique o tipo de contrato.' }, { status: 400 })
    if (!startDate) return NextResponse.json({ error: 'Indique a data de início.' }, { status: 400 })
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
      .insert([{
        farm_id: farmId,
        employee_id: employeeId,
        contract_type: contractType,
        start_date: startDate,
        end_date: endDate,
        contract_terms: contractTerms,
        status,
      }])
      .select('*, employee_records(id, employee_name, position)')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(flattenEmployeeRef(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao criar contrato.')
  }
}
