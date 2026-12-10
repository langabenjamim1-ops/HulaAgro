import type { getAdmin } from '@/lib/batches/server'

type Admin = ReturnType<typeof getAdmin>

export type FacilityGpsBinding = { ok: true } | { ok: false; error: string }

/**
 * Um galpão tem um único GPS (unidade Wialon), onde ficam todos os seus sensores, e uma unidade
 * só pode pertencer a um galpão da exploração. Associa a unidade ao galpão na primeira vez e
 * recusa sensores de outra unidade. Sem a migração 21 (coluna em falta) não aplica a regra.
 */
export async function bindFacilityGpsUnit(
  admin: Admin,
  farmId: string,
  facilityId: string,
  unitId: number,
  unitName: string | null
): Promise<FacilityGpsBinding> {
  const { data: facility, error } = await admin
    .from('facilities')
    .select('id, name, wialon_unit_id')
    .eq('id', facilityId)
    .eq('farm_id', farmId)
    .maybeSingle()
  if (error) {
    if (error.code === '42703') return { ok: true }
    throw new Error(error.message)
  }
  if (!facility) return { ok: false, error: 'Galpão inválido para esta exploração.' }

  const current = facility.wialon_unit_id != null ? Number(facility.wialon_unit_id) : null
  if (current !== null) {
    return current === unitId
      ? { ok: true }
      : { ok: false, error: `O galpão "${facility.name}" usa o GPS (unidade) ${current}. Todos os sensores do galpão têm de ser dessa unidade.` }
  }

  const { data: other, error: otherError } = await admin
    .from('facilities')
    .select('name')
    .eq('farm_id', farmId)
    .eq('wialon_unit_id', unitId)
    .neq('id', facilityId)
    .limit(1)
    .maybeSingle()
  if (otherError) throw new Error(otherError.message)
  if (other) return { ok: false, error: `A unidade GPS ${unitId} já está associada ao galpão "${other.name}".` }

  const { error: updateError } = await admin
    .from('facilities')
    .update({ wialon_unit_id: unitId, wialon_unit_name: unitName })
    .eq('id', facilityId)
    .eq('farm_id', farmId)
  if (updateError) throw new Error(updateError.message)
  return { ok: true }
}

/** Quando um galpão fica sem sensores, liberta o GPS para poder ser reutilizado. */
export async function releaseFacilityGpsIfEmpty(admin: Admin, farmId: string, facilityId: string) {
  const { count, error } = await admin
    .from('facility_sensors')
    .select('id', { count: 'exact', head: true })
    .eq('farm_id', farmId)
    .eq('facility_id', facilityId)
  if (error || (count ?? 0) > 0) return
  await admin.from('facilities').update({ wialon_unit_id: null, wialon_unit_name: null }).eq('id', facilityId).eq('farm_id', farmId)
}