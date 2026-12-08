export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'

export const EMPLOYMENT_STATUSES = ['active', 'on_leave', 'inactive', 'terminated'] as const

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('employee_records')
      .select('*')
      .eq('farm_id', farmId)

    if (status && (EMPLOYMENT_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('employment_status', status)
    }

    query = query.order('employee_name', { ascending: true })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[employees] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar funcionários.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const employeeName = cleanText(body.employee_name)
    const employeeCode = cleanText(body.employee_id)
    const position = cleanText(body.position)
    const hireDate = cleanDate(body.hire_date)
    const phone = cleanText(body.phone)
    const email = cleanText(body.email)
    const salaryBase = toNumber(body.salary_base) ?? 0
    const currency = (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3)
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
      .insert([{
        farm_id: farmId,
        employee_name: employeeName,
        employee_id: employeeCode,
        position,
        hire_date: hireDate,
        phone,
        email,
        salary_base: salaryBase,
        currency,
        employment_status: employmentStatus,
      }])
      .select('*')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar funcionário.')
  }
}
