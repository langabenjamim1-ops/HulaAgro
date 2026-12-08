export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, LOSS_TYPES } from '@/lib/batches/server'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const batchId = cleanText(request.nextUrl.searchParams.get('batch_id'))
    const lossType = cleanText(request.nextUrl.searchParams.get('loss_type'))
    const dateFrom = cleanDate(request.nextUrl.searchParams.get('from'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('batch_losses')
      .select('*, batches(id, batch_code, unit_cost, bird_type)')
      .eq('farm_id', farmId)

    if (batchId) query = query.eq('batch_id', batchId)
    if (lossType && (LOSS_TYPES as readonly string[]).includes(lossType)) {
      query = query.eq('loss_type', lossType)
    }
    if (dateFrom) query = query.gte('loss_date', dateFrom)

    query = query.order('loss_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[costs/losses] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const rows = (data || []).map((row) => {
      const r = row as Record<string, unknown>
      const batch = r.batches as { id?: string; batch_code?: string; unit_cost?: number | null; bird_type?: string | null } | null | undefined
      const unitCost = Number(batch?.unit_cost || 0)
      const quantity = Number(r.quantity || 0)
      return {
        ...r,
        batch_code: batch?.batch_code ?? null,
        bird_type: batch?.bird_type ?? null,
        unit_cost: unitCost,
        estimated_loss_value: Math.round(quantity * unitCost * 100) / 100,
      }
    })

    return NextResponse.json(rows)
  } catch (error) {
    return failure(error, 'Falha ao carregar perdas e mortalidade.')
  }
}
