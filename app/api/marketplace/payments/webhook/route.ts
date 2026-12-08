import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdmin } from '@/lib/batches/server'
import { getPaysuiteWebhookSecret, isRecord } from '@/lib/marketplace/paysuite'

export const dynamic = 'force-dynamic'

function isValidSignature(rawBody: string, signature: string, secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  const received = Buffer.from(signature, 'hex')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export async function POST(request: NextRequest) {
  const secret = getPaysuiteWebhookSecret()
  if (!secret) return NextResponse.json({ error: 'Webhook PaySuite não configurado.' }, { status: 503 })

  const rawBody = await request.text()
  const signature = request.headers.get('x-signature') || ''
  if (!isValidSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Assinatura do webhook inválida.' }, { status: 401 })
  }

  let event: unknown
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Payload de webhook inválido.' }, { status: 400 })
  }
  if (!isRecord(event) || typeof event.event !== 'string' || !isRecord(event.data)) {
    return NextResponse.json({ error: 'Payload de webhook incompleto.' }, { status: 400 })
  }

  const eventName = event.event
  const data = event.data
  if (!['payment.success','payment.failed','payout.success','payout.failed'].includes(eventName)) {
    return NextResponse.json({ ok: true, ignored: true })
  }
  const id = typeof data.id === 'string' ? data.id : ''
  const reference = typeof data.reference === 'string' ? data.reference : ''
  const amount = Number(data.amount)
  if (!id || !reference || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Dados de transacção inválidos.' }, { status: 400 })
  }

  const admin = getAdmin()
  const { error } = eventName.startsWith('payment.')
    ? await admin.rpc('marketplace_process_payment_event', {
      p_reference: reference,
      p_provider_payment_id: id,
      p_amount: amount,
      p_event: eventName,
    })
    : await admin.rpc('marketplace_process_payout_event', {
      p_reference: reference,
      p_provider_payout_id: id,
      p_amount: amount,
      p_event: eventName,
    })

  if (error) {
    console.error('[marketplace/webhook] Evento PaySuite rejeitado:', error.message)
    return NextResponse.json({ error: 'Evento não corresponde a um pagamento ou levantamento válido.' }, { status: 409 })
  }
  return NextResponse.json({ ok: true })
}
