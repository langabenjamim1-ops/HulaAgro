export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'

const ALLOWED_ROLES = ['owner', 'admin', 'manager', 'veterinarian', 'operator', 'viewer', 'user'] as const

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()
    const admin = getAdmin()

    const { data: me } = await admin
      .from('profiles')
      .select('id, tenant_id, role')
      .eq('id', userId)
      .maybeSingle()

    if (!me) return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 404 })

    const { data: target } = await admin
      .from('profiles')
      .select('id, tenant_id, role')
      .eq('id', id)
      .maybeSingle()

    if (!target || (me.tenant_id && target.tenant_id !== me.tenant_id) || (!me.tenant_id && target.id !== userId)) {
      return NextResponse.json({ error: 'Utilizador não encontrado nesta organização.' }, { status: 404 })
    }

    const fullName = cleanText(body.full_name)
    const phone = cleanText(body.phone)
    const nextRole = cleanText(body.role)

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (fullName !== null) update.full_name = fullName
    if (phone !== null || body.phone === '' || body.phone === null) update.phone = phone
    if (nextRole) {
      if (!(ALLOWED_ROLES as readonly string[]).includes(nextRole)) {
        return NextResponse.json({ error: 'Função de acesso inválida.' }, { status: 400 })
      }
      if (me.role !== 'owner' && me.role !== 'admin' && me.role !== 'platform_admin' && target.role !== nextRole) {
        return NextResponse.json({ error: 'Apenas administradores podem alterar permissões.' }, { status: 403 })
      }
      update.role = nextRole
    }

    const { data, error } = await admin
      .from('profiles')
      .update(update)
      .eq('id', id)
      .select('id, tenant_id, full_name, role, phone, default_farm_id, created_at')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar utilizador.')
  }
}
