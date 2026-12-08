export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'

export const HEALTH_STATUSES = ['healthy', 'illness', 'treatment', 'quarantine', 'recovered'] as const

function flattenRecord(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string; bird_type?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
    bird_type: batch?.bird_type ?? null,
  }
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const recordType = cleanText(request.nextUrl.searchParams.get('type'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('health_records')
      .select('*, batches(id, batch_code, bird_type)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (status && (HEALTH_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('health_status', status)
    } else if (recordType === 'quarantine') {
      query = query.eq('health_status', 'quarantine')
    }

    query = query.order('record_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[health] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenRecord(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar registos de saúde.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const recordDate = cleanDate(body.record_date)
    const healthStatus = cleanText(body.health_status)
    const batchId = cleanText(body.batch_id)
    const diseaseName = cleanText(body.disease_name)
    const medicationApplied = cleanText(body.medication_applied)
    const birdsAffected = toInt(body.birds_affected) ?? 0
    const birdsRecovered = toInt(body.birds_recovered) ?? 0
    const notes = cleanText(body.notes)

    if (!recordDate) {
      return NextResponse.json({ error: 'Indique a data do registo.' }, { status: 400 })
    }
    if (!healthStatus || !(HEALTH_STATUSES as readonly string[]).includes(healthStatus)) {
      return NextResponse.json({ error: 'Estado sanitário inválido.' }, { status: 400 })
    }
    if (birdsAffected < 0 || birdsRecovered < 0) {
      return NextResponse.json({ error: 'As quantidades de aves não podem ser negativas.' }, { status: 400 })
    }
    if (birdsAffected > 0 && birdsRecovered > birdsAffected) {
      return NextResponse.json({ error: 'As aves recuperadas não podem exceder as aves afetadas.' }, { status: 400 })
    }

    const admin = getAdmin()
    if (batchId) {
      const { data: batch, error: batchError } = await admin
        .from('batches')
        .select('id')
        .eq('id', batchId)
        .eq('farm_id', farmId)
        .maybeSingle()
      if (batchError || !batch) {
        return NextResponse.json({ error: 'Lote inválido para esta exploração.' }, { status: 400 })
      }
    }

    const { data, error } = await admin
      .from('health_records')
      .insert([{
        farm_id: farmId,
        batch_id: batchId,
        record_date: recordDate,
        health_status: healthStatus,
        disease_name: diseaseName,
        medication_applied: medicationApplied,
        birds_affected: birdsAffected,
        birds_recovered: birdsRecovered,
        notes,
      }])
      .select('*, batches(id, batch_code, bird_type)')
      .single()

    if (error) {
      console.error('[health] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(flattenRecord(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao criar registo de saúde.')
  }
}
