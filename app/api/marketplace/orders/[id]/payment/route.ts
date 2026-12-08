import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdmin } from '@/lib/batches/server'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import {
  getPaysuiteApiToken,
  getPaysuiteFeeRate,
  getPaysuiteWebhookSecret,
  isRecord,
  PaysuiteApiError,
  paysuiteRequest,
  type PaysuiteCheckoutMethod,
} from '@/lib/marketplace/paysuite'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const methods: PaysuiteCheckoutMethod[] = ['mpesa','emola','credit_card']

function isCheckoutMethod(value: unknown): value is PaysuiteCheckoutMethod {
  return methods.some(method => method === value)
}

export async function GET(_request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão.' }, { status: 401 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  const { data: order, error: orderError } = await supabase
    .from('marketplace_orders')
    .select('id,buyer_user_id')
    .eq('id', id)
    .maybeSingle()
  if (orderError) return NextResponse.json({ error: 'Não foi possível verificar o pedido.' }, { status: 502 })
  if (!order || order.buyer_user_id !== user.id) {
    return NextResponse.json({ error: 'Pedido não encontrado ou sem permissão.' }, { status: 404 })
  }

  const { data: payment, error } = await getAdmin()
    .from('marketplace_payments')
    .select('method,status,checkout_url')
    .eq('order_id', id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Não foi possível carregar o estado do pagamento.' }, { status: 502 })
  return NextResponse.json({ payment: payment ?? null })
}

export async function POST(request: NextRequest, context: Context) {
  const supabase = await getSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicie sessão para pagar.' }, { status: 401 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Método de pagamento inválido.' }, { status: 400 })
  }
  if (!isRecord(body) || !isCheckoutMethod(body.method)) {
    return NextResponse.json({ error: 'Escolha M-Pesa, e-Mola ou cartão.' }, { status: 400 })
  }
  const method = body.method
  const apiToken = getPaysuiteApiToken()
  const webhookSecret = getPaysuiteWebhookSecret()
  const feeRate = getPaysuiteFeeRate(method)
  if (!apiToken || !webhookSecret || feeRate === null) {
    return NextResponse.json({
      error: 'Pagamentos ainda não estão configurados. Defina as credenciais PaySuite e a taxa contratual deste método no servidor.',
    }, { status: 503 })
  }

  const reference = `HA${randomUUID().replace(/-/g,'')}`
  const admin = getAdmin()
  const { data: paymentId, error: createError } = await admin.rpc('marketplace_start_payment', {
    p_order_id: id,
    p_buyer_user_id: user.id,
    p_method: method,
    p_reference: reference,
    p_fee_rate: feeRate,
  })
  if (createError || typeof paymentId !== 'string') {
    return NextResponse.json({ error: createError?.message || 'Não foi possível preparar o pagamento.' }, { status: 409 })
  }

  const { data: payment, error: paymentError } = await admin
    .from('marketplace_payments')
    .select('id,reference,method,amount,currency,status,checkout_url,provider_payment_id')
    .eq('id', paymentId)
    .maybeSingle()
  if (paymentError || !payment) {
    return NextResponse.json({ error: 'Não foi possível recuperar o pagamento preparado.' }, { status: 502 })
  }
  if (payment.method !== method) {
    return NextResponse.json({ error: 'Já existe uma tentativa de pagamento com outro método para este pedido.' }, { status: 409 })
  }
  if (payment.status === 'paid') return NextResponse.json({ paid: true })
  if (payment.checkout_url) return NextResponse.json({ checkout_url: payment.checkout_url })
  if (payment.status !== 'initiating') {
    return NextResponse.json({ error: 'O pagamento já está a ser processado. Actualize o pedido antes de tentar novamente.' }, { status: 409 })
  }

  const { data: claim, error: claimError } = await admin
    .from('marketplace_payments')
    .update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', payment.id)
    .eq('status', 'initiating')
    .select('id')
    .maybeSingle()
  if (claimError || !claim) {
    if (claimError) return NextResponse.json({ error: 'Não foi possível reservar o checkout. Tente novamente.' }, { status: 502 })
    const { data: latest } = await admin
      .from('marketplace_payments')
      .select('status,checkout_url')
      .eq('id', payment.id)
      .maybeSingle()
    if (latest?.checkout_url) return NextResponse.json({ checkout_url: latest.checkout_url })
    if (latest?.status === 'paid') return NextResponse.json({ paid: true })
    return NextResponse.json({ error: 'O checkout já está a ser preparado. Actualize o pedido dentro de instantes.' }, { status: 409 })
  }

  const { data: updatedOrder, error: stateError } = await admin.from('marketplace_orders')
    .update({ payment_status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('payment_status', 'initiating')
    .select('id')
    .maybeSingle()
  if (stateError || !updatedOrder) {
    const { error: paymentUpdateError } = await admin.from('marketplace_payments')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', payment.id)
      .eq('status', 'pending')
    const { error: orderUpdateError } = await admin.from('marketplace_orders')
      .update({ payment_status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('payment_status', 'initiating')
    if (paymentUpdateError || orderUpdateError) console.error('[marketplace/payment] Falha ao reverter reserva de pagamento:', paymentUpdateError?.message || orderUpdateError?.message)
    return NextResponse.json({ error: 'Não foi possível activar o pagamento para este pedido.' }, { status: 502 })
  }

  try {
    const checkout = await paysuiteRequest('/payments', {
      amount: Number(payment.amount),
      method,
      reference: payment.reference,
      description: `Pedido HULA ${id.slice(0,8)}`,
      return_url: `${request.nextUrl.origin}/modules/marketplace?payment=return`,
      webhook_url: `${request.nextUrl.origin}/api/marketplace/payments/webhook`,
    })
    const providerId = typeof checkout.id === 'string' ? checkout.id : ''
    const checkoutUrl = typeof checkout.checkout_url === 'string' ? checkout.checkout_url : ''
    let url: URL
    try {
      url = new URL(checkoutUrl)
    } catch {
      throw new Error('A PaySuite não devolveu um endereço de checkout válido.')
    }
    if (!providerId || url.protocol !== 'https:') {
      throw new Error('A PaySuite devolveu dados de checkout incompletos.')
    }

    const { error: saveError } = await admin
      .from('marketplace_payments')
      .update({
        provider_payment_id: providerId,
        checkout_url: url.toString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id)
    if (saveError) throw new Error('Checkout criado, mas não foi possível guardar a referência. Não tente pagar novamente; contacte o suporte.')
    return NextResponse.json({ checkout_url: url.toString() })
  } catch (error) {
    if (error instanceof PaysuiteApiError && error.status >= 400 && error.status < 500) {
      const { error: paymentUpdateError } = await admin.from('marketplace_payments')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', payment.id)
        .eq('status', 'pending')
      const { error: orderUpdateError } = await admin.from('marketplace_orders')
        .update({ payment_status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', id)
        .in('payment_status', ['pending','initiating'])
      if (paymentUpdateError || orderUpdateError) {
        console.error('[marketplace/payment] Não foi possível guardar a rejeição do checkout:', paymentUpdateError?.message || orderUpdateError?.message)
      }
    }
    console.error('[marketplace/payment] Não foi possível concluir a preparação do checkout:', error instanceof Error ? error.message : error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Não foi possível iniciar o checkout. O estado do pagamento foi preservado; actualize o pedido antes de qualquer nova tentativa.',
    }, { status: 502 })
  }
}
