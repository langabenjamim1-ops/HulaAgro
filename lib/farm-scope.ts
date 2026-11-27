import { getAdmin } from '@/lib/batches/server'

type Admin = ReturnType<typeof getAdmin>

export async function ownsBatch(admin: Admin, farmId: string, batchId: string) {
  const { data } = await admin.from('batches').select('id').eq('id', batchId).eq('farm_id', farmId).maybeSingle()
  return Boolean(data)
}

export async function ownsFacility(admin: Admin, farmId: string, facilityId: string) {
  const { data } = await admin.from('facilities').select('id').eq('id', facilityId).eq('farm_id', farmId).maybeSingle()
  return Boolean(data)
}
