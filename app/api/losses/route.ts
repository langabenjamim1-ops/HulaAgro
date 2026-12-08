export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, dbErrorMessage, failure, getAdmin } from '@/lib/batches/server'

// Baixas (mortalidade e descartes) de toda a quinta autenticada. batch_losses é a fonte única das aves vivas,
// por isso esta lista inclui as mortes registadas no manejo diário, no formulário do lote e em "Baixas".
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const dateTo = cleanDate(request.nextUrl.searchParams.get('to'))
    const lossType = cleanText(request.nextUrl.searchParams.get('type'))
    const page = getApiPage(request)
    if (dateFrom && dateTo && dateFrom > dateTo) return NextResponse.json({ error: 'A data inicial não pode ser posterior à data final.' }, { status: 400 })
    if (lossType && !['mortality', 'culled'].includes(lossType)) return NextResponse.json({ error: 'Tipo de baixa inválido.' }, { status: 400 })

    let query = getAdmin()
      .from('batch_losses')
      .select('*')
      .eq('farm_id', farmId)
      .order('loss_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (batchId) query = query.eq('batch_id', batchId)
    if (dateFrom) query = query.gte('loss_date', dateFrom)
    if (dateTo) query = query.lte('loss_date', dateTo)
    if (lossType) query = query.eq('loss_type', lossType)
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[losses] GET:', error)
      return NextResponse.json({ error: dbErrorMessage(error) }, { status: 500 })
    }
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar as baixas')
  }
}
