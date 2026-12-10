import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { getAdmin } from '@/lib/batches/server'
import { isMissingWialonTable } from '@/lib/environment/wialon-farm'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit')) || 50, 1), 200)
    const { data, error } = await getAdmin()
      .from('wialon_report_runs')
      .select('id, user_id, resource_id, template_id, template_name, object_mode, objects, period_from, period_to, status, duration_ms, tables_count, rows_count, error_message, created_at')
      .eq('farm_id', farmId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) {
      if (isMissingWialonTable(error)) {
        return NextResponse.json({
          ok: true,
          available: false,
          runs: [],
          message: 'A tabela do histórico ainda não existe. Execute supabase/migrations/20_wialon_report_runs.sql no SQL Editor do Supabase.',
        })
      }
      throw new Error(error.message)
    }
    return NextResponse.json({ ok: true, available: true, runs: data ?? [] })
  } catch (error) {
    console.error('[Fleet] GET /api/wialon/reports/history:', error)
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Falha ao consultar o histórico.' },
      { status: 503 },
    )
  }
}