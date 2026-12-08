import { NextRequest, NextResponse } from 'next/server'
import { getAdmin } from '@/lib/batches/server'
import { isRecord } from '@/lib/marketplace/paysuite'
import { getSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const providerStatuses = ['confirmed_failed','not_found'] as const

export async function POST(request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Não foi possível verificar as permissões.' }, { status: 502 })
  if (profile?.role !== 'platform_admin') {
    return NextResponse.json({ error: 'Acesso reservado à administração da plataforma.' }, { status: 403 })
  }

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados de reconciliação inválidos.' }, { status: 400 })
  }
  if (
    !isRecord(body) ||
    body.confirmed_not_paid !== true ||
    typeof body.provider_status !== 'string' ||
    !providerStatuses.some(status => status === body.provider_status) ||
    typeof body.note !== 'string' ||
    body.note.trim().length < 10 ||
    body.note.trim().length > 500
  ) {
    return NextResponse.json({
      error: 'Confirme que a PaySuite não pagou, indique o estado verificado e registe uma nota de 10 a 500 caracteres.',
    }, { status: 400 })
  }

  const { data, error } = await getAdmin().rpc('marketplace_reconcile_failed_payout', {
    p_order_id: id,
    p_reconciled_by: user.id,
    p_provider_status: body.provider_status,
    p_note: body.note.trim(),
  })
  if (error) {
    console.error('[marketplace/payout-reconciliation] Falha ao reconciliar levantamento:', error.message)
    return NextResponse.json({ error: error.message }, { status: 409 })
  }
  return NextResponse.json({ ok: true, reconciliation: data })
}
