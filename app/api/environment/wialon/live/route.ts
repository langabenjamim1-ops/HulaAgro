export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin } from '@/lib/batches/server'
import { getWialonUnits } from '@/lib/wialon'
import { isMissingWialonTable, resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const [{ resolved, migrationRequired }, sensorsRes] = await Promise.all([
      resolveFarmWialonAccount(admin, farmId),
      admin
        .from('facility_sensors')
        .select('*, facilities(id, name)')
        .eq('farm_id', farmId)
        .order('created_at', { ascending: false }),
    ])

    const mappings = (sensorsRes.data || []).map((row) => {
      const facility = (row as Record<string, unknown>).facilities as { name?: string } | null | undefined
      return {
        ...(row as Record<string, unknown>),
        facility_name: facility?.name ?? null,
      }
    })
    const tableMissing = migrationRequired || isMissingWialonTable(sensorsRes.error)

    if (!resolved) {
      return NextResponse.json({
        ok: false,
        source: null,
        accountLabel: null,
        apiHost: null,
        migrationRequired: tableMissing,
        error: 'Nenhuma conta Wialon configurada para esta exploração. Clique em "Configurar conta Wialon" para ligar a conta do cliente.',
        units: [],
        mappings,
      })
    }

    try {
      const units = await getWialonUnits(undefined, {
        token: resolved.token,
        host: resolved.host,
      })

      if (resolved.source === 'client' && !tableMissing) {
        await admin
          .from('wialon_accounts')
          .update({ last_sync_at: new Date().toISOString() })
          .eq('farm_id', farmId)
          .eq('account_purpose', 'environment')
      }

      return NextResponse.json({
        ok: true,
        source: resolved.source,
        accountLabel: resolved.accountLabel,
        apiHost: resolved.host,
        migrationRequired: tableMissing,
        updatedAt: new Date().toISOString(),
        units,
        mappings,
      })
    } catch (wialonErr) {
      return NextResponse.json({
        ok: false,
        source: resolved.source,
        accountLabel: resolved.accountLabel,
        apiHost: resolved.host,
        migrationRequired: tableMissing,
        error: wialonErr instanceof Error ? wialonErr.message : 'Falha ao consultar o Wialon.',
        units: [],
        mappings,
      })
    }
  } catch (error) {
    return failure(error, 'Falha ao consultar sensores Wialon.')
  }
}
