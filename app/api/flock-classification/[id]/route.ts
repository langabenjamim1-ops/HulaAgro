export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, lossTotals, todayISO, withStats } from '@/lib/batches/server'
import { criterionById, gradesTotal, readCriterionId, summarize } from '@/lib/classification'
import { cullQuantity, parseGrades } from '@/lib/classification-server'

type Ctx = { params: Promise<{ id: string }> }

async function loadOwn(farmId: string, id: string) {
  const admin = getAdmin()
  const { data, error } = await admin
    .from('flock_classifications')
    .select('*, batches!inner(farm_id, start_date)')
    .eq('id', id)
    .eq('batches.farm_id', farmId)
    .maybeSingle()
  return { admin, row: data as (Record<string, unknown> & { batches?: { start_date?: string } }) | null, error }
}

const cullLossId = (details: unknown) => {
  const id = details && typeof details === 'object' ? (details as { cull_loss_id?: unknown }).cull_loss_id : null
  return typeof id === 'string' ? id : null
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { farmId, userId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()
    const bad = (message: string) => NextResponse.json({ error: message }, { status: 400 })
    const { admin, row, error } = await loadOwn(farmId, id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!row) return NextResponse.json({ error: 'Classificação não encontrada.' }, { status: 404 })

    const update: Record<string, unknown> = {}
    let date = String(row.classification_date).slice(0, 10)
    if ('classification_date' in body) {
      date = cleanDate(body.classification_date) || todayISO()
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
      if (date > tomorrow) return bad('A data não pode estar no futuro.')
      if (row.batches?.start_date && date < row.batches.start_date.slice(0, 10)) return bad('A data não pode ser antes da entrada do lote.')
      update.classification_date = date
    }

    if ('grades' in body) {
      const parsed = parseGrades(body.grades)
      if (!parsed.grades) return bad(parsed.error || 'Classes inválidas.')
      const wanted = cleanText(body.criterion) ?? readCriterionId(row.classification_details)
      const criterion = wanted ? criterionById(wanted) : null
      if (wanted && (!criterion || criterion.type !== row.classification_type)) return bad('Critério de classificação inválido para este tipo.')
      const total = gradesTotal(parsed.grades)

      // Sincroniza a baixa de descarte ligada a esta classificação.
      const existingLoss = cullLossId(row.classification_details)
      const cull = body.register_cull === true ? cullQuantity(criterion?.id, parsed.grades) : 0
      let lossId: string | null = existingLoss
      if (cull > 0) {
        const batchId = String(row.batch_id)
        const { data: batch } = await admin.from('batches').select('*').eq('id', batchId).eq('farm_id', farmId).maybeSingle()
        if (!batch) return NextResponse.json({ error: 'Lote não encontrado.' }, { status: 404 })
        let previous = 0
        if (existingLoss) {
          const { data: old } = await admin.from('batch_losses').select('quantity').eq('id', existingLoss).maybeSingle()
          previous = old?.quantity ?? 0
        }
        const alive = withStats(batch, (await lossTotals(admin, [batchId]))[batchId]).alive_count + previous
        if (cull > alive) return bad(`O refugo (${cull}) é maior que as aves vivas do lote (${alive}).`)
        const fields = { loss_date: date, quantity: cull, loss_type: 'culled', cause: 'Classificação (refugo)', notes: 'Registado automaticamente pela classificação de bandos.' }
        const exists = existingLoss && previous > 0
        const result = exists
          ? await admin.from('batch_losses').update(fields).eq('id', existingLoss).select().single()
          : await admin.from('batch_losses').insert([{ ...fields, farm_id: farmId, batch_id: batchId, created_by: userId }]).select().single()
        if (result.error || !result.data) return bad(`Não foi possível atualizar a baixa do refugo: ${result.error?.message ?? 'erro desconhecido'}`)
        lossId = result.data.id as string
      } else if (existingLoss) {
        await admin.from('batch_losses').delete().eq('id', existingLoss)
        lossId = null
      }

      update.classification_details = { criterion: criterion?.id ?? null, grades: parsed.grades, ...(lossId ? { cull_loss_id: lossId } : {}) }
      update.total_birds = total
      update.grading_results = summarize(parsed.grades)
    } else if ('classification_date' in update) {
      // Só mudou a data: a baixa ligada acompanha-a.
      const existingLoss = cullLossId(row.classification_details)
      if (existingLoss) await admin.from('batch_losses').update({ loss_date: date }).eq('id', existingLoss)
    }
    if ('notes' in body) update.notes = cleanText(body.notes)
    if (!Object.keys(update).length) return bad('Nada para atualizar.')

    const { data, error: updateError } = await admin.from('flock_classifications').update({ ...update, updated_at: new Date().toISOString() }).eq('id', id).select().maybeSingle()
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 })
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar a classificação')
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const { admin, row, error } = await loadOwn(farmId, id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!row) return NextResponse.json({ error: 'Classificação não encontrada.' }, { status: 404 })
    // Por defeito mantém a baixa (as aves já saíram); só a remove se o cliente o pedir.
    const removeLoss = request.nextUrl.searchParams.get('remove_loss') === '1'
    const lossId = cullLossId(row.classification_details)
    const { error: deleteError } = await admin.from('flock_classifications').delete().eq('id', id)
    if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 400 })
    if (removeLoss && lossId) await admin.from('batch_losses').delete().eq('id', lossId)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error, 'Falha ao apagar a classificação')
  }
}
