import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { getWialonUnits } from '@/lib/wialon'
import { fleetCredentials, getEnvironmentUnitIds, getFarmFleet } from '@/lib/wialon-farm-fleet'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { resolved } = await resolveFarmWialonAccount(getAdmin(), farmId, 'fleet')
    if (!resolved) {
      return NextResponse.json(
        {
          ok: false,
          source: 'fleet',
          error: 'Nenhuma conta de rastreamento configurada para esta exploração.',
          units: [],
        },
        { status: 503 }
      )
    }

    const admin = getAdmin()
    const fullFleet = request.nextUrl.searchParams.get('full') === '1'
    const fleet = fullFleet ? await getFarmFleet(admin, farmId, resolved, request.nextUrl.searchParams.get('refresh') === '1') : null
    const excluded = fleet ? new Set<number>() : await getEnvironmentUnitIds(admin, farmId, resolved)
    const units = fleet?.units ?? (await getWialonUnits(undefined, fleetCredentials(resolved))).filter((unit) => !excluded.has(unit.id))

    return NextResponse.json({
      ok: true,
      source: 'fleet',
      accountLabel: resolved.accountLabel,
      updatedAt: fleet?.updatedAt ?? new Date().toISOString(),
      units,
    })
  } catch (error) {
    console.error('[Fleet] GET /api/wialon/units:', error)

    return NextResponse.json(
      {
        ok: false,
        source: 'fleet',
        error: error instanceof Error ? error.message : 'Falha ao consultar unidades da frota.',
        units: [],
      },
      { status: 503 }
    )
  }
}