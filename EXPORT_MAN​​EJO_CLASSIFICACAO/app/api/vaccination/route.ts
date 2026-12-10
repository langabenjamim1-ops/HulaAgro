export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt, toNumber } from '@/lib/batches/server'

export const VACCINATION_STATUSES = ['scheduled', 'applied', 'cancelled'] as const

function flattenVaccination(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  const facility = row.facilities as { id?: string; name?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
    facility_name: facility?.name ?? null,
  }
}

export function vaccinationDbError(error: { code?: string; message?: string }) {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return 'A tabela vaccination_records ainda não existe no Supabase. Execute supabase/migrations/12_vaccination_records.sql no SQL Editor.'
  }
  return error.message || 'Erro na base de dados de vacinação.'
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const facilityId = cleanText(request.nextUrl.searchParams.get('facility_id'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('vaccination_records')
      .select('*, batches(id, batch_code), facilities(id, name)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (facilityId) query = query.eq('facility_id', facilityId)
    if (status && (VACCINATION_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }

    query = query
      .order('application_date', { ascending: false, nullsFirst: false })
      .order('scheduled_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[vaccination] GET:', error)
      return NextResponse.json({ error: vaccinationDbError(error) }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenVaccination(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar registos de vacinação.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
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
      .insert([{
        farm_id: farmId,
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
      }])
      .select('*, batches(id, batch_code), facilities(id, name)')
      .single()

    if (error) {
      console.error('[vaccination] POST:', error)
      return NextResponse.json({ error: vaccinationDbError(error) }, { status: 500 })
    }

    return NextResponse.json(flattenVaccination(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar vacinação.')
  }
}
