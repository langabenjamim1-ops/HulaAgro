import { getAdmin } from '@/lib/batches/server'

export const SENSOR_TYPES = [
  'temperature',
  'humidity',
  'ventilation',
  'energy',
  'co2',
  'ammonia',
  'other',
] as const

export type FacilitySensorType = (typeof SENSOR_TYPES)[number]
export type WialonAccountPurpose = 'environment' | 'fleet'

export function parseAccountPurpose(raw: string | null | undefined): WialonAccountPurpose {
  return raw === 'fleet' ? 'fleet' : 'environment'
}

export function isMissingWialonTable(error: { code?: string; message?: string } | null | undefined) {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'))
}

export function wialonEnvDbError(error: { code?: string; message?: string }) {
  if (isMissingWialonTable(error)) {
    return 'As tabelas wialon_accounts e facility_sensors ainda não existem no Supabase. Execute supabase/migrations/14_wialon_environment_sensors.sql no SQL Editor.'
  }
  if (error.code === '42703') {
    return 'A segregação de contas ainda não foi aplicada na base de dados. Execute supabase/migrations/17_wialon_segregated_accounts.sql no SQL Editor.'
  }
  if (error.code === '23505') {
    return 'Este sensor (Unidade + Sensor ID) já está associado a um galpão nesta exploração.'
  }
  return error.message || 'Erro na base de dados de rastreamento.'
}

export function maskToken(token: string) {
  const clean = token.trim()
  if (clean.length <= 6) return '••••••'
  return `••••••${clean.slice(-6)}`
}

export interface ResolvedWialonAccount {
  source: 'client' | 'system'
  purpose: WialonAccountPurpose
  accountLabel: string
  host: string
  token: string
}

export function getSystemWialonFallback(purpose: WialonAccountPurpose): Omit<ResolvedWialonAccount, 'purpose'> | null {
  const token = purpose === 'fleet'
    ? process.env.WIALON_FLEET_TOKEN?.trim()
    : (process.env.WIALON_ENVIRONMENT_TOKEN?.trim() || process.env.WIALON_TOKEN?.trim())
  if (!token) return null

  const host = purpose === 'fleet'
    ? (process.env.WIALON_FLEET_API_HOST?.trim() || process.env.WIALON_API_HOST || 'https://hst-api.wialon.com')
    : (process.env.WIALON_ENVIRONMENT_API_HOST?.trim() || process.env.WIALON_API_HOST || 'https://hst-api.wialon.com')

  return {
    source: 'system',
    accountLabel: purpose === 'fleet' ? 'Conta padrão da frota' : 'Conta padrão do sistema',
    host: host.trim(),
    token,
  }
}

/**
 * A conta Wialon "de sistema" (variáveis de ambiente) só pode servir a exploração dona da plataforma
 * (HULAAGRO_FARM_ID). Cada cliente tem de ter o seu próprio token em wialon_accounts; sem isto,
 * um cliente sem conta configurada passaria a ver as viaturas e sensores de outras contas.
 */
export function isSystemFallbackAllowed(farmId: string) {
  const ownerFarmId = process.env.HULAAGRO_FARM_ID?.trim()
  return Boolean(ownerFarmId) && farmId === ownerFarmId
}

export async function resolveFarmWialonAccount(
  admin: ReturnType<typeof getAdmin>,
  farmId: string,
  purpose: WialonAccountPurpose = 'environment'
): Promise<{ resolved: ResolvedWialonAccount | null; migrationRequired: boolean }> {
  let { data, error } = await admin
    .from('wialon_accounts')
    .select('account_label, api_host, wialon_token, is_active')
    .eq('farm_id', farmId)
    .eq('account_purpose', purpose)
    .maybeSingle()

  // Compatibilidade se a migração 17 ainda não tiver sido executada
  if (error && error.code === '42703') {
    const legacy = await admin
      .from('wialon_accounts')
      .select('account_label, api_host, wialon_token, is_active')
      .eq('farm_id', farmId)
      .maybeSingle()
    data = legacy.data
    error = legacy.error
  }

  if (error && isMissingWialonTable(error)) {
    const fallback = isSystemFallbackAllowed(farmId) ? getSystemWialonFallback(purpose) : null
    return {
      migrationRequired: true,
      resolved: fallback
        ? {
            ...fallback,
            purpose,
          }
        : null,
    }
  }

  if (data && data.is_active && data.wialon_token?.trim()) {
    return {
      migrationRequired: false,
      resolved: {
        source: 'client',
        purpose,
        accountLabel: data.account_label || (purpose === 'fleet' ? 'Conta da frota' : 'Conta de ambiência'),
        host: (data.api_host || 'https://hst-api.wialon.com').trim(),
        token: data.wialon_token.trim(),
      },
    }
  }

  const fallback = isSystemFallbackAllowed(farmId) ? getSystemWialonFallback(purpose) : null
  return {
    migrationRequired: false,
    resolved: fallback
      ? {
          ...fallback,
          purpose,
        }
      : null,
  }
}