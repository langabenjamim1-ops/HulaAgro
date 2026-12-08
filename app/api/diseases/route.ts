export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('diseases')
      .select('*')
      .eq('farm_id', farmId)
      .order('disease_name', { ascending: true })

    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[diseases] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar catálogo de doenças.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const diseaseName = cleanText(body.disease_name)
    const diseaseCode = cleanText(body.disease_code)
    const symptoms = cleanText(body.symptoms)
    const treatmentMethod = cleanText(body.treatment_method)
    const preventionMeasures = cleanText(body.prevention_measures)

    if (!diseaseName) {
      return NextResponse.json({ error: 'Indique o nome da doença.' }, { status: 400 })
    }

    const admin = getAdmin()
    const { data, error } = await admin
      .from('diseases')
      .insert([{
        farm_id: farmId,
        disease_name: diseaseName,
        disease_code: diseaseCode,
        symptoms,
        treatment_method: treatmentMethod,
        prevention_measures: preventionMeasures,
      }])
      .select('*')
      .single()

    if (error) {
      console.error('[diseases] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar doença.')
  }
}
