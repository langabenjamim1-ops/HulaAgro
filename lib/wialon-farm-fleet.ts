import type { getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount, type ResolvedWialonAccount } from '@/lib/environment/wialon-farm'
import { getWialonFleetData, type WialonCredentials } from '@/lib/wialon'

type Admin = ReturnType<typeof getAdmin>

export function fleetCredentials(resolved: ResolvedWialonAccount): WialonCredentials {
  return { token: resolved.token, host: resolved.host, applyScope: resolved.source === 'system' }
}

const sameHost = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '')

/**
 * GPS dos galpões (unidades com sensores de ambiência associados a um galpão desta exploração).
 * Só são excluídos da frota quando a conta de ambiência e a da frota são a mesma conta Wialon;
 * com contas separadas não há mistura possível.
 */
export async function getEnvironmentUnitIds(admin: Admin, farmId: string, fleetAccount: ResolvedWialonAccount) {
  const { resolved: environment } = await resolveFarmWialonAccount(admin, farmId, 'environment')
  if (!environment || environment.token !== fleetAccount.token || !sameHost(environment.host, fleetAccount.host)) {
    return new Set<number>()
  }
  const { data, error } = await admin.from('facility_sensors').select('wialon_unit_id').eq('farm_id', farmId)
  if (error) {
    // Tabela ainda inexistente ou erro: sem mapeamento de galpões não há nada para excluir.
    return new Set<number>()
  }
  return new Set((data ?? []).map((row) => Number(row.wialon_unit_id)).filter(Number.isFinite))
}

/** Frota da exploração: dados da Wialon sem as unidades que são GPS de galpões. */
export async function getFarmFleet(admin: Admin, farmId: string, resolved: ResolvedWialonAccount, refresh = false) {
  const [fleet, excluded] = await Promise.all([
    getWialonFleetData(refresh, fleetCredentials(resolved)),
    getEnvironmentUnitIds(admin, farmId, resolved),
  ])
  if (!excluded.size) return { ...fleet, environmentUnitsExcluded: 0 }
  const units = fleet.units.filter((unit) => !excluded.has(unit.id))
  return {
    ...fleet,
    units,
    groups: fleet.groups.map((group) => ({ ...group, unitIds: group.unitIds.filter((id) => !excluded.has(id)) })),
    environmentUnitsExcluded: fleet.units.length - units.length,
  }
}