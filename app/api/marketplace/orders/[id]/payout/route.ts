import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { startMarketplacePayout } from '@/lib/marketplace/payout'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  const { data: order, error } = await supabase
    .from('marketplace_orders')
    .select('id,status,seller_user_id,payout_status')
    .eq('id', id)
    .maybeSingle()
  if (error || !order || order.seller_user_id !== user.id) {
    return NextResponse.json({ error: 'Pedido não encontrado ou sem permissão.' }, { status: 404 })
  }
  if (order.status !== 'completed' || !['pending','needs_setup'].includes(order.payout_status)) {
    if (order.payout_status === 'failed') {
      return NextResponse.json({ error: 'A PaySuite marcou o levantamento como falhado. A HULA deve confirmar o resultado antes de permitir nova tentativa.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Este levantamento não pode ser repetido neste estado.' }, { status: 409 })
  }

  try {
    const payoutStatus = await startMarketplacePayout(id, request.nextUrl.origin)
    return NextResponse.json({ payout_status: payoutStatus })
  } catch (payoutError) {
    console.error('[marketplace/payout] Não foi possível repetir o levantamento:', payoutError instanceof Error ? payoutError.message : payoutError)
    return NextResponse.json({ error: 'Não foi possível iniciar o levantamento. Verifique a configuração e tente novamente.' }, { status: 502 })
  }
}
