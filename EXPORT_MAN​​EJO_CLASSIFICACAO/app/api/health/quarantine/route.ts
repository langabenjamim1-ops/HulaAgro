export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'

export const QUARANTINE_STATUSES = ['active', 'extended', 'released', 'cancelled'] as const

function flattenQuarantine(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
  }
}

export function quarantineDbError(error: { code?: string; message?: string }) {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return 'A tabela quarantine_records ainda não existe no Supabase. Execute supabase/migrations/13_quarantine_records.sql no SQL Editor.'
  }
  return error.message || 'Erro na base de dados de quarentena.'
}

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('quarantine_records')
      .select('*, batches(id, batch_code)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (status && (QUARANTINE_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }

    query = query.order('start_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[quarantine] GET:', error)
      return NextResponse.json({ error: quarantineDbError(error) }, { status: 500 })
    }

    return NextResponse.json((data || []).map((row) => flattenQuarantine(row as Record<string, unknown>)))
  } catch (error) {
    return failure(error, 'Falha ao carregar registos de quarentena.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const batchId = cleanText(body.batch_id)
    const startDate = cleanDate(body.start_date)
    const expectedEndDate = cleanDate(body.expected_end_date)
    const releaseDate = cleanDate(body.release_date)
    const reason = cleanText(body.reason)
    const areaLocation = cleanText(body.area_location)
    const birdsQuarantined = toInt(body.birds_quarantined) ?? 0
    const status = cleanText(body.status) || 'active'
    const notes = cleanText(body.notes)

    if (!startDate) {
      return NextResponse.json({ error: 'Indique a data de início da quarentena.' }, { status: 400 })
    }
    if (!reason) {
      return NextResponse.json({ error: 'Indique o motivo da quarentena.' }, { status: 400 })
    }
    if (!areaLocation) {
      return NextResponse.json({ error: 'Indique o local / área de isolamento.' }, { status: 400 })
    }
    if (!(QUARANTINE_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado de quarentena inválido.' }, { status: 400 })
    }
    if (birdsQuarantined < 0) {
      return NextResponse.json({ error: 'A quantidade de aves em quarentena não pode ser negativa.' }, { status: 400 })
    }
    if (expectedEndDate && expectedEndDate < startDate) {
      return NextResponse.json({ error: 'A previsão de término não pode ser anterior ao início.' }, { status: 400 })
    }
    if (releaseDate && releaseDate < startDate) {
      return NextResponse.json({ error: 'A data de liberação não pode ser anterior ao início.' }, { status: 400 })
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

    const { data, error } = await admin
      .from('quarantine_records')
      .insert([{
        farm_id: farmId,
        batch_id: batchId,
        start_date: startDate,
        expected_end_date: expectedEndDate,
        release_date: releaseDate,
        reason,
        birds_quarantined: birdsQuarantined,
        area_location: areaLocation,
        status,
        notes,
      }])
      .select('*, batches(id, batch_code)')
      .single()

    if (error) {
      console.error('[quarantine] POST:', error)
      return NextResponse.json({ error: quarantineDbError(error) }, { status: 500 })
    }

    return NextResponse.json(flattenQuarantine(data as Record<string, unknown>), { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao criar registo de quarentena.')
  }
}
