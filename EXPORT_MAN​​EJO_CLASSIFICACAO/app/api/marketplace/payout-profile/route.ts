import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const methods = ['mpesa', 'emola', 'mkesh']
// Mesmos papéis que as políticas RLS de marketplace_seller_payout_profiles (ver 005_fix_payout_profile_access.sql)
const managerRoles = ['owner', 'manager', 'platform_admin']

type Supabase = Awaited<ReturnType<typeof getSupabaseServerClient>>

// Lê tenant e papel do utilizador autenticado e devolve um erro específico em cada falha,
// em vez de um 403 genérico que esconde a causa real.
async function getAccount(supabase: Supabase, userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('tenant_id, role')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error('[payout-profile] Erro ao ler profiles:', error.code, error.message)
    return {
      error: NextResponse.json(
        {
          error: 'Não foi possível ler o perfil da conta.',
          ...(process.env.NODE_ENV !== 'production' ? { detail: `${error.code}: ${error.message}` } : {}),
        },
        { status: 500 },
      ),
    }
  }
  if (!data) {
    return { error: NextResponse.json({ error: 'Esta conta não tem perfil criado. Contacte o suporte.' }, { status: 403 }) }
  }
  if (!data.tenant_id) {
    return { error: NextResponse.json({ error: 'A conta não está associada a nenhuma organização.' }, { status: 403 }) }
  }
  return { tenantId: data.tenant_id as string, role: String(data.role ?? '') }
}

export async function GET() {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const account = await getAccount(supabase, user.id)
  if ('error' in account) return account.error

  const { data: profile, error: profileError } = await supabase
    .from('marketplace_seller_payout_profiles')
    .select('method,phone,account_holder,updated_at')
    .eq('tenant_id', account.tenantId)
    .maybeSingle()
  if (profileError) {
    console.error('[payout-profile] Erro ao ler dados de recebimento:', profileError.code, profileError.message)
    return NextResponse.json({ error: 'Não foi possível carregar os dados privados de recebimento. Confirme se a migração de pagamentos foi aplicada.' }, { status: 502 })
  }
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
  const digits = phone.replace(/\D/g, '')
  if (!methods.includes(method) || !/^\+?[\d\s()-]{8,24}$/.test(phone) || digits.length < 8 || digits.length > 15 || accountHolder.length < 2 || accountHolder.length > 120) {
    return NextResponse.json({ error: 'Indique um método, número de carteira e titular válidos.' }, { status: 400 })
  }

  const account = await getAccount(supabase, user.id)
  if ('error' in account) return account.error

  if (!managerRoles.includes(account.role)) {
    return NextResponse.json({ error: 'Apenas o proprietário ou um gestor da conta pode alterar os dados de recebimento.' }, { status: 403 })
  }

  const { data, error } = await supabase
    .from('marketplace_seller_payout_profiles')
    .upsert({
      tenant_id: account.tenantId,
      method,
      phone,
      account_holder: accountHolder,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id' })
    .select('method,phone,account_holder,updated_at')
    .single()
  if (error) {
    console.error('[payout-profile] Erro ao guardar:', error.code, error.message)
    return NextResponse.json({ error: 'Não foi possível guardar os dados de recebimento.' }, { status: 403 })
  }
  return NextResponse.json({ profile: data })
}