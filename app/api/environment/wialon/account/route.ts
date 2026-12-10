export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'
import { getWialonSession } from '@/lib/wialon'
import {
  getSystemWialonFallback,
  isSystemFallbackAllowed,
  isMissingWialonTable,
  maskToken,
  parseAccountPurpose,
  wialonEnvDbError,
} from '@/lib/environment/wialon-farm'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const purpose = parseAccountPurpose(request.nextUrl.searchParams.get('purpose'))
    const admin = getAdmin()

    let { data, error } = await admin
      .from('wialon_accounts')
      .select('id, account_purpose, account_label, api_host, wialon_token, ingest_secret, is_active, last_sync_at, updated_at')
      .eq('farm_id', farmId)
      .eq('account_purpose', purpose)
      .maybeSingle()

    if (error && error.code === '42703') {
      const legacy = await admin
        .from('wialon_accounts')
        .select('id, account_label, api_host, wialon_token, ingest_secret, is_active, last_sync_at, updated_at')
        .eq('farm_id', farmId)
        .maybeSingle()
      data = legacy.data as typeof data
      error = legacy.error
    }

    if (error) {
      if (isMissingWialonTable(error)) {
        const fallback = isSystemFallbackAllowed(farmId) ? getSystemWialonFallback(purpose) : null
        return NextResponse.json({
          purpose,
          has_client_account: false,
          account_label: null,
          api_host: fallback?.host || process.env.WIALON_API_HOST || 'https://hst-api.wialon.com',
          token_preview: null,
          is_active: false,
          has_system_fallback: Boolean(fallback),
          migration_required: true,
        })
      }
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }

    return NextResponse.json({
      purpose,
      has_client_account: Boolean(data),
      account_label: data?.account_label ?? null,
      api_host: data?.api_host ?? (process.env.WIALON_API_HOST || 'https://hst-api.wialon.com'),
      token_preview: data?.wialon_token ? maskToken(data.wialon_token) : null,
      ingest_secret: data?.ingest_secret ?? null,
      is_active: Boolean(data?.is_active),
      last_sync_at: data?.last_sync_at ?? null,
      has_system_fallback: isSystemFallbackAllowed(farmId) && Boolean(getSystemWialonFallback(purpose)),
      migration_required: false,
    })
  } catch (error) {
    return failure(error, 'Falha ao consultar conta de rastreamento.')
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()
    const purpose = parseAccountPurpose(body.purpose ?? request.nextUrl.searchParams.get('purpose'))

    const apiHost = (cleanText(body.api_host) || 'https://hst-api.wialon.com').replace(/\/+$/, '')
    const incomingToken = cleanText(body.wialon_token)
    let accountLabel = cleanText(body.account_label)
    const isActive = body.is_active !== false

    const admin = getAdmin()
    const { data: existing, error: existingErr } = await admin
      .from('wialon_accounts')
      .select('id, wialon_token')
      .eq('farm_id', farmId)
      .eq('account_purpose', purpose)
      .maybeSingle()

    if (existingErr) {
      if (isMissingWialonTable(existingErr) || existingErr.code === '42703') {
        return NextResponse.json({ error: wialonEnvDbError(existingErr) }, { status: 500 })
      }
    }

    const tokenToUse = incomingToken || existing?.wialon_token?.trim()
    if (!tokenToUse) {
      return NextResponse.json({ error: 'Indique o token da conta do cliente.' }, { status: 400 })
    }

    let wialonUserName: string | null = null
    if (isActive) {
      try {
        const session = await getWialonSession({ token: tokenToUse, host: apiHost })
        wialonUserName = session.user?.nm || null
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao autenticar na conta.'
        return NextResponse.json({ error: `Não foi possível validar o token: ${msg}` }, { status: 400 })
      }
    }

    if (!accountLabel && wialonUserName) {
      accountLabel = wialonUserName
    }

    const payload = {
      farm_id: farmId,
      account_purpose: purpose,
      account_label: accountLabel,
      api_host: apiHost,
      wialon_token: tokenToUse,
      is_active: isActive,
      last_sync_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    const result = existing?.id
      ? await admin
          .from('wialon_accounts')
          .update(payload)
          .eq('id', existing.id)
          .select('id, account_purpose, account_label, api_host, wialon_token, ingest_secret, is_active, last_sync_at')
          .single()
      : await admin
          .from('wialon_accounts')
          .insert([payload])
          .select('id, account_purpose, account_label, api_host, wialon_token, ingest_secret, is_active, last_sync_at')
          .single()

    if (result.error) {
      return NextResponse.json({ error: wialonEnvDbError(result.error) }, { status: 500 })
    }

    return NextResponse.json({
      purpose,
      has_client_account: true,
      account_label: result.data.account_label,
      api_host: result.data.api_host,
      token_preview: maskToken(result.data.wialon_token),
      ingest_secret: result.data.ingest_secret,
      is_active: result.data.is_active,
      last_sync_at: result.data.last_sync_at,
      wialon_user: wialonUserName,
    })
  } catch (error) {
    return failure(error, 'Falha ao guardar conta de rastreamento.')
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const purpose = parseAccountPurpose(request.nextUrl.searchParams.get('purpose'))
    const admin = getAdmin()
    const { error } = await admin
      .from('wialon_accounts')
      .delete()
      .eq('farm_id', farmId)
      .eq('account_purpose', purpose)

    if (error) {
      return NextResponse.json({ error: wialonEnvDbError(error) }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao remover conta de rastreamento.')
  }
}