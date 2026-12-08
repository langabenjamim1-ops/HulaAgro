export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin } from '@/lib/batches/server'

export async function GET() {
  try {
    const { userId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const { data: me, error: meError } = await admin
      .from('profiles')
      .select('id, tenant_id, role')
      .eq('id', userId)
      .maybeSingle()

    if (meError || !me) {
      return NextResponse.json({ error: 'Perfil do utilizador não encontrado.' }, { status: 404 })
    }

    let query = admin
      .from('profiles')
      .select('id, tenant_id, full_name, role, phone, default_farm_id, created_at')
      .order('created_at', { ascending: true })

    if (me.tenant_id) {
      query = query.eq('tenant_id', me.tenant_id)
    } else {
      query = query.eq('id', userId)
    }

    const { data, error } = await query
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    return NextResponse.json({
      current_user_id: userId,
      current_role: me.role,
      users: data || [],
    })
  } catch (error) {
    return failure(error, 'Falha ao carregar utilizadores.')
  }
}
