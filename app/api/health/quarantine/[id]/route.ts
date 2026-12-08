export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'
import { QUARANTINE_STATUSES, quarantineDbError } from '../route'

function flattenQuarantine(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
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
      .update({
        batch_id: batchId,
        start_date: startDate,
        expected_end_date: expectedEndDate,
        release_date: releaseDate,
        reason,
        birds_quarantined: birdsQuarantined,
        area_location: areaLocation,
        status,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, batches(id, batch_code)')
      .maybeSingle()

    if (error) {
      console.error('[quarantine] PUT [id]:', error)
      return NextResponse.json({ error: quarantineDbError(error) }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Registo de quarentena não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(flattenQuarantine(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar registo de quarentena.')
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
      .from('quarantine_records')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      console.error('[quarantine] DELETE [id]:', error)
      return NextResponse.json({ error: quarantineDbError(error) }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo de quarentena.')
  }
}
