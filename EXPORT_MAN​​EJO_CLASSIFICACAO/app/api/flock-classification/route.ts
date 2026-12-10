export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, lossTotals, todayISO, withStats } from '@/lib/batches/server'
import { CLASSIFICATION_TYPES, criterionById, gradesTotal, summarize } from '@/lib/classification'
import { cullQuantity, parseGrades } from '@/lib/classification-server'

type Joined = { batches?: { batch_code?: string; bird_type?: string } | null } & Record<string, unknown>
const flatten = ({ batches, ...row }: Joined) => ({ ...row, batch_code: batches?.batch_code ?? null, bird_type: batches?.bird_type ?? null })

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = request.nextUrl.searchParams.get('batch_id')
    const type = request.nextUrl.searchParams.get('type')
    const page = getApiPage(request)

    // A tabela não tem farm_id: o isolamento por quinta faz-se pelo lote (junção interna).
    let query = getAdmin()
      .from('flock_classifications')
      .select('*, batches!inner(farm_id, batch_code, bird_type)')
      .eq('batches.farm_id', farmId)
      .order('classification_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (batchId) query = query.eq('batch_id', batchId)
    if (type && (CLASSIFICATION_TYPES as readonly string[]).includes(type)) query = query.eq('classification_type', type)
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[flock-classification] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json((data || []).map((row) => flatten(row as Joined)))
  } catch (error) {
    return failure(error, 'Falha ao carregar as classificações')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId, userId } = await getAuthenticatedFarmContext()
    const body = await request.json()
    const bad = (message: string) => NextResponse.json({ error: message }, { status: 400 })

    const batchId = cleanText(body.batch_id)
    const type = cleanText(body.classification_type)
    const date = cleanDate(body.classification_date) || todayISO()
    if (!batchId) return bad('Escolha o lote.')
    if (!type || !(CLASSIFICATION_TYPES as readonly string[]).includes(type)) return bad('Tipo de classificação inválido.')
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    if (date > tomorrow) return bad('A data não pode estar no futuro.')
    const parsed = parseGrades(body.grades)
    if (!parsed.grades) return bad(parsed.error || 'Classes inválidas.')
    const criterionId = cleanText(body.criterion)
    const criterion = criterionId ? criterionById(criterionId) : null
    if (criterionId && (!criterion || criterion.type !== type)) return bad('Critério de classificação inválido para este tipo.')

    const admin = getAdmin()
    const { data: batch, error: batchError } = await admin.from('batches').select('*').eq('id', batchId).eq('farm_id', farmId).maybeSingle()
    if (batchError) return NextResponse.json({ error: batchError.message }, { status: 500 })
    if (!batch) return NextResponse.json({ error: 'Lote não encontrado.' }, { status: 404 })
    if (date < String(batch.start_date).slice(0, 10)) return bad('A data não pode ser antes da entrada do lote.')

    const total = gradesTotal(parsed.grades)
    if (type === 'birds') {
      const alive = withStats(batch, (await lossTotals(admin, [batchId]))[batchId]).alive_count
      if (total > alive) return bad(`O total (${total}) é maior que as aves vivas do lote (${alive}).`)
    }

    const cull = body.register_cull === true ? cullQuantity(criterion?.id, parsed.grades) : 0
    const { data, error } = await admin.from('flock_classifications').insert([{
      batch_id: batchId,
      classification_date: date,
      classification_type: type,
      total_birds: total,
      classification_details: { criterion: criterion?.id ?? null, grades: parsed.grades },
      grading_results: summarize(parsed.grades),
      notes: cleanText(body.notes),
    }]).select().single()
    if (error) {
      console.error('[flock-classification] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Refugo de aves → baixa (descarte) no bando. Se falhar, desfaz a classificação para não ficar a meio.
    if (cull > 0) {
      const { data: loss, error: lossError } = await admin.from('batch_losses').insert([{
        farm_id: farmId, batch_id: batchId, loss_date: date, quantity: cull, loss_type: 'culled',
        cause: 'Classificação (refugo)', notes: 'Registado automaticamente pela classificação de bandos.', created_by: userId,
      }]).select().single()
      if (lossError || !loss) {
        await admin.from('flock_classifications').delete().eq('id', data.id)
        console.error('[flock-classification] baixa:', lossError)
        return NextResponse.json({ error: `Não foi possível registar a baixa do refugo: ${lossError?.message ?? 'erro desconhecido'}` }, { status: 400 })
      }
      const details = { criterion: criterion?.id ?? null, grades: parsed.grades, cull_loss_id: loss.id }
      await admin.from('flock_classifications').update({ classification_details: details }).eq('id', data.id)
      data.classification_details = details
    }
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar a classificação')
  }
}
