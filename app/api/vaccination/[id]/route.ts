export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt, toNumber } from '@/lib/batches/server'
import { VACCINATION_STATUSES, vaccinationDbError } from '../route'

function flattenVaccination(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  const facility = row.facilities as { id?: string; name?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
    facility_name: facility?.name ?? null,
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const vaccineName = cleanText(body.vaccine_name)
    const vaccineType = cleanText(body.vaccine_type)
    const status = cleanText(body.status) || 'applied'
    const scheduledDate = cleanDate(body.scheduled_date)
    const applicationDate = cleanDate(body.application_date)
    const applicationMethod = cleanText(body.application_method)
    const batchId = cleanText(body.batch_id)
    const facilityId = cleanText(body.facility_id)
    const birdsVaccinated = toInt(body.birds_vaccinated) ?? 0
    const dosageVolumeMl = toNumber(body.dosage_volume_ml) ?? 0
    const reactionObserved = cleanText(body.reaction_observed)
    const notes = cleanText(body.notes)

    if (!vaccineName) {
      return NextResponse.json({ error: 'Indique o nome da vacina.' }, { status: 400 })
    }
    if (!(VACCINATION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado de vacinação inválido.' }, { status: 400 })
    }
    if (status === 'applied' && !applicationDate) {
      return NextResponse.json({ error: 'Indique a data de aplicação.' }, { status: 400 })
    }
    if (status === 'scheduled' && !scheduledDate) {
      return NextResponse.json({ error: 'Indique a data agendada.' }, { status: 400 })
    }
    if (birdsVaccinated < 0 || dosageVolumeMl < 0) {
      return NextResponse.json({ error: 'A quantidade de aves e a dosagem não podem ser negativas.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (batchId) {
      const { data: batch } = await admin
        .from('batches')
        .select('id')
        .eq('id', batchId)
        .eq('farm_id', farmId)
        .maybeSingle()
      if (!batch) {
        return NextResponse.json({ error: 'Lote inválido para esta exploração.' }, { status: 400 })
      }
    }
    if (facilityId) {
      const { data: facility } = await admin
        .from('facilities')
        .select('id')
        .eq('id', facilityId)
        .eq('farm_id', farmId)
        .maybeSingle()
      if (!facility) {
        return NextResponse.json({ error: 'Galpão inválido para esta exploração.' }, { status: 400 })
      }
    }

    const { data, error } = await admin
      .from('vaccination_records')
      .update({
        batch_id: batchId,
        facility_id: facilityId,
        vaccine_name: vaccineName,
        vaccine_type: vaccineType,
        status,
        scheduled_date: scheduledDate,
        application_date: applicationDate,
        application_method: applicationMethod,
        birds_vaccinated: birdsVaccinated,
        dosage_volume_ml: dosageVolumeMl,
        reaction_observed: reactionObserved,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, batches(id, batch_code), facilities(id, name)')
      .maybeSingle()

    if (error) {
      console.error('[vaccination] PUT [id]:', error)
      return NextResponse.json({ error: vaccinationDbError(error) }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Registo de vacinação não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(flattenVaccination(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar registo de vacinação.')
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
      .from('vaccination_records')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      console.error('[vaccination] DELETE [id]:', error)
      return NextResponse.json({ error: vaccinationDbError(error) }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo de vacinação.')
  }
}
