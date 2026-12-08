import { getAdmin } from '@/lib/batches/server'
import { getPaysuiteApiToken, getPaysuiteWebhookSecret, isRecord, PaysuiteApiError, paysuiteRequest } from '@/lib/marketplace/paysuite'

export async function startMarketplacePayout(orderId: string, origin: string) {
  const admin = getAdmin()
  if (!getPaysuiteApiToken() || !getPaysuiteWebhookSecret()) {
    const { error } = await admin
      .from('marketplace_orders')
      .update({ payout_status: 'needs_setup', updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .in('payout_status', ['pending','needs_setup'])
    if (error) throw new Error('Não foi possível actualizar o estado do levantamento.')
    return 'needs_setup'
  }

  const { data, error } = await admin.rpc('marketplace_prepare_payout', { p_order_id: orderId })
  if (error) throw new Error(error.message)
  if (!isRecord(data) || typeof data.status !== 'string') throw new Error('Resposta inválida ao preparar o levantamento.')
  if (data.status === 'needs_setup') return 'needs_setup'
  if (
    typeof data.payout_id !== 'string' ||
    typeof data.reference !== 'string' ||
    typeof data.amount !== 'number' ||
    typeof data.method !== 'string' ||
    typeof data.phone !== 'string' ||
    typeof data.holder !== 'string'
  ) throw new Error('Os dados do levantamento estão incompletos.')

  try {
    const payout = await paysuiteRequest('/payouts', {
      amount: data.amount,
      currency: 'MZN',
      reference: data.reference,
      description: `Marketplace HULA ${orderId.slice(0,8)}`,
      beneficiary: { phone: data.phone, holder: data.holder },
      method: data.method,
      webhook_url: `${origin}/api/marketplace/payments/webhook`,
    })
    const providerId = typeof payout.id === 'string' ? payout.id : ''
    if (!providerId) throw new Error('A PaySuite não devolveu a referência do levantamento.')
    const { error: saveError } = await admin
      .from('marketplace_payouts')
      .update({ provider_payout_id: providerId, status: 'processing', updated_at: new Date().toISOString() })
      .eq('id', data.payout_id)
      .eq('status', 'initiating')
    if (saveError) {
      console.error('[marketplace/payout] O levantamento foi criado mas a referência não pôde ser guardada:', saveError.message)
    }
    return 'processing'
  } catch (error) {
    if (error instanceof PaysuiteApiError && error.status >= 400 && error.status < 500) {
      const { error: payoutUpdateError } = await admin
        .from('marketplace_payouts')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', data.payout_id)
        .in('status', ['initiating','processing'])
      const { error: orderUpdateError } = await admin
        .from('marketplace_orders')
        .update({ payout_status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .eq('payout_reference', data.reference)
      if (payoutUpdateError || orderUpdateError) {
        console.error('[marketplace/payout] Não foi possível guardar a falha do levantamento:', payoutUpdateError?.message || orderUpdateError?.message)
      }
      console.error('[marketplace/payout] A PaySuite recusou o levantamento:', error.message)
      return 'failed'
    }

    console.error('[marketplace/payout] Estado do levantamento incerto; aguardar confirmação PaySuite:', error instanceof Error ? error.message : error)
    return 'processing'
  }
}
