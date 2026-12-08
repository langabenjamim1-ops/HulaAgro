export type PaysuiteCheckoutMethod = 'mpesa' | 'emola' | 'credit_card'

export class PaysuiteApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'PaysuiteApiError'
  }
}

export function getPaysuiteApiToken() {
  return process.env.PAYSUITE_API_TOKEN?.trim() || null
}

export function getPaysuiteWebhookSecret() {
  return process.env.PAYSUITE_WEBHOOK_SECRET?.trim() || null
}

export function getPaysuiteFeeRate(method: PaysuiteCheckoutMethod) {
  const key = {
    mpesa: 'PAYSUITE_FEE_RATE_MPESA',
    emola: 'PAYSUITE_FEE_RATE_EMOLA',
    credit_card: 'PAYSUITE_FEE_RATE_CARD',
  }[method]
  const raw = process.env[key]?.trim()
  if (!raw) return null
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 && value < 1 ? value : null
}

export async function paysuiteRequest(path: string, body: Record<string, unknown>) {
  const token = getPaysuiteApiToken()
  if (!token) throw new Error('PaySuite API não configurada.')

  const response = await fetch(`https://paysuite.tech/api/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    cache: 'no-store',
  })

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new PaysuiteApiError('A PaySuite devolveu uma resposta inválida.', response.status)
  }
  if (!response.ok || !isRecord(payload) || payload.status !== 'success' || !isRecord(payload.data)) {
    const message = isRecord(payload) && typeof payload.message === 'string' ? payload.message : ''
    throw new PaysuiteApiError(message || `A PaySuite rejeitou o pedido (${response.status}).`, response.status)
  }
  return payload.data
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
