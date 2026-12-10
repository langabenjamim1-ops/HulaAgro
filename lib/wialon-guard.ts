/**
 * Lista de operações permitidas na Wialon Remote API a partir do Hula Agro.
 *
 * O token tem Full Access, mas o Hula Agro só pode LER dados operacionais e
 * executar relatórios. Qualquer outro serviço é recusado aqui, no backend,
 * antes de sair um pedido para a Wialon (apagar viaturas, alterar sensores,
 * odómetros, dispositivos, motoristas, etc. nunca passam).
 */
const ALLOWED_SERVICES = new Set<string>([
  'token/login',
  'core/logout',
  // Leitura
  'core/search_items',
  'core/search_item',
  'unit/calc_last',
  'resource/get_notification_data',
  'report/get_report_data',
  // Execução de relatórios
  'report/exec_report',
  'report/get_result_rows',
  'report/cleanup_result',
])

export function assertWialonServiceAllowed(service: string) {
  if (!ALLOWED_SERVICES.has(service)) {
    throw new Error(`Operação Wialon não permitida no Hula Agro: ${service}`)
  }
}

/** Âmbito da frota mostrada no Hula Agro quando o token vê várias contas Wialon. */
export interface FleetScope {
  resourceNames: string[]
  groupNames: string[]
}

function splitNames(raw: string | undefined) {
  return (raw ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean)
}

/**
 * WIALON_FLEET_SCOPE_RESOURCES — nomes de recursos/contas Wialon (ex.: MultiSis)
 * WIALON_FLEET_SCOPE_GROUPS    — nomes de grupos de unidades
 * Sem nenhuma das duas, a frota não é filtrada.
 */
export function getFleetScope(): FleetScope | null {
  const resourceNames = splitNames(process.env.WIALON_FLEET_SCOPE_RESOURCES)
  const groupNames = splitNames(process.env.WIALON_FLEET_SCOPE_GROUPS)
  if (!resourceNames.length && !groupNames.length) return null
  return { resourceNames, groupNames }
}