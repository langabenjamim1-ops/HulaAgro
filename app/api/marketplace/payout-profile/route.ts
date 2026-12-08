import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const methods = ['mpesa','emola','mkesh']

export async function GET() {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { data, error } = await supabase
    .from('profiles')
    .select('tenant_id')
    .eq('id', user.id)
    .maybeSingle()
  if (error || !data) return NextResponse.json({ error: 'Não foi possível identificar a conta.' }, { status: 403 })

  const { data: profile, error: profileError } = await supabase
    .from('marketplace_seller_payout_profiles')
    .select('method,phone,account_holder,updated_at')
    .eq('tenant_id', data.tenant_id)
    .maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Não foi possível carregar os dados privados de recebimento. Confirme se a migração de pagamentos foi aplicada.' }, { status: 502 })
  return NextResponse.json({ profile: profile ?? null })
}

export async function PUT(request: NextRequest) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  let body: { method?: string; phone?: string; account_holder?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados de recebimento inválidos.' }, { status: 400 })
  }

  const method = typeof body.method === 'string' ? body.method : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const accountHolder = typeof body.account_holder === 'string' ? body.account_holder.trim() : ''
  const digits = phone.replace(/\D/g,'')
  if (!methods.includes(method) || !/^\+?[\d\s()-]{8,24}$/.test(phone) || digits.length < 8 || digits.length > 15 || accountHolder.length < 2 || accountHolder.length > 120) {
    return NextResponse.json({ error: 'Indique um método, número de carteira e titular válidos.' }, { status: 400 })
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('tenant_id')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError || !profile) return NextResponse.json({ error: 'Não foi possível identificar a conta.' }, { status: 403 })

  const { data, error } = await supabase
    .from('marketplace_seller_payout_profiles')
    .upsert({
      tenant_id: profile.tenant_id,
      method,
      phone,
      account_holder: accountHolder,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id' })
    .select('method,phone,account_holder,updated_at')
    .single()
  if (error) return NextResponse.json({ error: 'Não foi possível guardar os dados. Apenas o proprietário ou um gestor da conta pode alterá-los.' }, { status: 403 })
  return NextResponse.json({ profile: data })
}
