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
    const page = getApiPage(request)

    let query = getAdmin()
      .from('batch_losses')
      .select('*')
      .eq('farm_id', farmId)
      .order('loss_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (batchId) query = query.eq('batch_id', batchId)
    if (dateFrom) query = query.gte('loss_date', dateFrom)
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
