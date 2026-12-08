export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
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
      .update({
        disease_name: diseaseName,
        disease_code: diseaseCode,
        symptoms,
        treatment_method: treatmentMethod,
        prevention_measures: preventionMeasures,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) {
      console.error('[diseases] PUT [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Doença não encontrada.' }, { status: 404 })
    }

    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar doença.')
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const admin = getAdmin()

    const { error } = await admin
      .from('diseases')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      console.error('[diseases] DELETE [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar doença.')
  }
}
