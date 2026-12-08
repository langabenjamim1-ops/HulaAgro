import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(_request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  const { data: order, error: orderError } = await supabase
    .from('marketplace_orders')
    .select('id')
    .eq('id', id)
    .maybeSingle()
  if (orderError || !order) return NextResponse.json({ error: 'Pedido não encontrado ou sem permissão.' }, { status: 404 })

  const { data, error } = await supabase
    .from('marketplace_messages')
    .select('id,order_id,sender_user_id,content,created_at')
    .eq('order_id', id)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) return NextResponse.json({ error: 'Não foi possível carregar as mensagens. Confirme se a migração 003_marketplace_communications.sql foi aplicada.' }, { status: 502 })
  return NextResponse.json({ messages: (data ?? []).reverse() })
}

export async function POST(request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  let body: { content?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Mensagem inválida.' }, { status: 400 })
  }

  const content = typeof body.content === 'string' ? body.content.trim() : ''
  if (!content || content.length > 2000) {
    return NextResponse.json({ error: 'A mensagem deve ter entre 1 e 2.000 caracteres.' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('marketplace_messages')
    .insert({ order_id: id, sender_user_id: user.id, content })
    .select('id,order_id,sender_user_id,content,created_at')
    .single()

  if (error) return NextResponse.json({ error: 'Não foi possível enviar a mensagem. Confirme se o pedido ainda está aberto.' }, { status: 403 })
  return NextResponse.json({ message: data }, { status: 201 })
}
