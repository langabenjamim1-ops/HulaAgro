import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { getWialonFleetData } from '@/lib/wialon'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { resolved } = await resolveFarmWialonAccount(getAdmin(), farmId, 'fleet')
    if (!resolved) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Nenhuma conta de rastreamento configurada para esta exploração. Configure o acesso da frota.',
        },
        { status: 503 }
      )
    }

    const refresh = request.nextUrl.searchParams.get('refresh') === '1'
    const data = await getWialonFleetData(refresh, { token: resolved.token, host: resolved.host })
    return NextResponse.json({ ok: true, accountLabel: resolved.accountLabel, ...data })
  } catch (error) {
    console.error('[Fleet] GET /api/wialon/fleet:', error)
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Falha ao consultar dados da frota.',
      },
      { status: 503 }
    )
  }
}
