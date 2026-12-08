export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toInt } from '@/lib/batches/server'
import { HEALTH_STATUSES } from '../route'

function flattenRecord(row: Record<string, unknown>) {
  const batch = row.batches as { id?: string; batch_code?: string; bird_type?: string } | null | undefined
  return {
    ...row,
    batch_code: batch?.batch_code ?? null,
    bird_type: batch?.bird_type ?? null,
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const admin = getAdmin()

    const { data, error } = await admin
      .from('health_records')
      .select('*, batches(id, batch_code, bird_type)')
      .eq('id', id)
      .eq('farm_id', farmId)
      .maybeSingle()

    if (error) {
      console.error('[health] GET [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Registo de saúde não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(flattenRecord(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao carregar registo de saúde.')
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
      .update({
        batch_id: batchId,
        record_date: recordDate,
        health_status: healthStatus,
        disease_name: diseaseName,
        medication_applied: medicationApplied,
        birds_affected: birdsAffected,
        birds_recovered: birdsRecovered,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*, batches(id, batch_code, bird_type)')
      .maybeSingle()

    if (error) {
      console.error('[health] PUT [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Registo de saúde não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(flattenRecord(data as Record<string, unknown>))
  } catch (error) {
    return failure(error, 'Falha ao atualizar registo de saúde.')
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
      .from('health_records')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) {
      console.error('[health] DELETE [id]:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar registo de saúde.')
  }
}
