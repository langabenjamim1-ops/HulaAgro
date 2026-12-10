import { classifySensor, type WialonUnit } from '@/lib/wialon-types'
import { assertWialonServiceAllowed, getFleetScope } from '@/lib/wialon-guard'

const DEFAULT_HOST = 'https://hst-api.wialon.com'

export interface WialonCredentials {
  token?: string
  host?: string
  /** Aplica WIALON_FLEET_SCOPE_* à frota (só para a conta de sistema, nunca para contas de clientes). */
  applyScope?: boolean
}

type WialonResponse<T> = T & { error?: number }

function getHost(hostOverride?: string) {
  return (hostOverride?.trim() || process.env.WIALON_API_HOST || DEFAULT_HOST).replace(/\/+$/, '')
}

export async function wialonRequest<T>(
  service: string,
  params: Record<string, unknown>,
  sid?: string,
  hostOverride?: string
): Promise<WialonResponse<T>> {
  assertWialonServiceAllowed(service)
  const url = new URL(`${getHost(hostOverride)}/wialon/ajax.html`)
  url.searchParams.set('svc', service)
  url.searchParams.set('params', JSON.stringify(params))
  if (sid) url.searchParams.set('sid', sid)

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Wialon HTTP ${response.status}`)
  }

  const data = await response.json()
  if (typeof data === 'number' && data !== 0) {
    throw new Error(`Wialon API error ${data}`)
  }
  if (typeof data === 'object' && data !== null && 'error' in data && data.error) {
    throw new Error(`Wialon API error ${data.error}`)
  }

  return data
}

export async function getWialonSession(credentials?: WialonCredentials) {
  const token = (credentials?.token ?? process.env.WIALON_TOKEN)?.trim()
  if (!token) {
    throw new Error('Token Wialon não configurado para esta exploração.')
  }

  const data = await wialonRequest<{
    eid: string
    user?: { nm?: string; id?: number }
  }>('token/login', { token, fl: 256 + 512 }, undefined, credentials?.host)

  if (!data.eid) {
    throw new Error('Wialon não devolveu uma sessão válida')
  }

  return data
}

export async function getWialonUnits(
  sessionArg?: Awaited<ReturnType<typeof getWialonSession>>,
  credentials?: WialonCredentials
): Promise<WialonUnit[]> {
  const session = sessionArg ?? await getWialonSession(credentials)

  // 1 = general, 1024 = last position/message,
  // 4096 = sensors, 2097152 = connection status.
  const flags = 1 + 1024 + 4096 + 2097152

  const result = await wialonRequest<{
    items: Array<Record<string, any>>
  }>(
    'core/search_items',
    {
      spec: {
        itemsType: 'avl_unit',
        propName: 'sys_name',
        propValueMask: '*',
        sortType: 'sys_name',
      },
      force: 1,
      flags,
      from: 0,
      to: 0,
    },
    session.eid,
    credentials?.host
  )

  const items = result.items || []
  if (!items.length) return []

  // calc_last returns the latest calculated sensor values and key indicators
  // for all requested units in a single request.
  const calculated = await wialonRequest<Array<Record<string, any>>>(
    'unit/calc_last',
    { itemIds: items.map((item) => Number(item.id)) },
    session.eid,
    credentials?.host
  )

  const calcByUnit = new Map<number, Record<string, any>>(
    (calculated || []).map((item) => [Number(item.i), item])
  )

  return items.map((item) => {
    const id = Number(item.id)
    const calc = calcByUnit.get(id)
    const sensorsConfig = item.sens || {}
    const sensorValues = calc?.sensors || {}

    const sensors = Object.values(sensorsConfig).map((sensor: any) => {
      const value = sensorValues[String(sensor.id)]
      return {
        id: Number(sensor.id),
        name: String(sensor.n || `Sensor ${sensor.id}`),
        type: String(sensor.t || ''),
        kind: classifySensor(String(sensor.t || '')),
        unit: String(sensor.m || ''),
        parameter: String(sensor.p || ''),
        value: value?.value ?? null,
        formattedValue: value?.format?.value ?? null,
      }
    })

    return {
      id,
      name: String(item.nm || `Unidade ${id}`),
      position: item.pos
        ? {
            latitude: Number(item.pos.y),
            longitude: Number(item.pos.x),
            altitude: Number(item.pos.z ?? 0),
            speed: Number(item.pos.s ?? 0),
            course: Number(item.pos.c ?? 0),
            satellites: Number(item.pos.sc ?? 0),
            timestamp: Number(item.pos.t ?? 0),
          }
        : null,
      // `netconn` (flag 2097152) é o estado real da ligação; sem ele, cai para o critério anterior.
      connected: item.netconn !== undefined ? Number(item.netconn) === 1 : Boolean(item.lmsg?.rt),
      lastMessageTimestamp: Number(item.pos?.t ?? 0),
      lastCommunication: Number(item.lmsg?.t ?? item.pos?.t ?? 0),
      accountId: item.bact !== undefined ? Number(item.bact) : null,
      mileage: calc?.mileage?.format?.value ?? null,
      engineHours: calc?.engine_hours?.format?.value ?? null,
      sensors,
    } satisfies WialonUnit
  })
}

type WialonItem = Record<string, any> & { id: number; nm?: string }

async function searchWialonItems(
  sessionId: string,
  itemsType: string,
  flags: number,
  hostOverride?: string,
): Promise<WialonItem[]> {
  const result = await wialonRequest<{ items?: WialonItem[] }>(
    'core/search_items',
    {
      spec: {
        itemsType,
        propName: 'sys_name',
        propValueMask: '*',
        sortType: 'sys_name',
      },
      force: 1,
      flags,
      from: 0,
      to: 0,
    },
    sessionId,
    hostOverride,
  )
  return result.items ?? []
}

async function loadWialonFleetData(credentials?: WialonCredentials) {
  const session = await getWialonSession(credentials)
  const host = credentials?.host
  const [units, groups, users, resources, routes] = await Promise.all([
    getWialonUnits(session, credentials),
    searchWialonItems(session.eid, 'avl_unit_group', 1, host),
    searchWialonItems(session.eid, 'user', 1 + 2 + 256, host),
    searchWialonItems(session.eid, 'avl_resource', 1 + 128 + 256 + 1024 + 4096 + 8192 + 32768, host),
    searchWialonItems(session.eid, 'avl_route', 1 + 256 + 512 + 1024 + 2048, host),
  ])

  const drivers = resources.flatMap((resource) => Object.values(resource.drvrs ?? {}).map((driver: any) => ({
    id: Number(driver.id),
    resourceId: Number(resource.id),
    resourceName: String(resource.nm || ''),
    name: String(driver.n || `Motorista ${driver.id}`),
    code: String(driver.c || ''),
    phone: String(driver.p || ''),
    description: String(driver.ds || ''),
    assignedUnitId: Number(driver.bu || 0) || null,
    assignmentTimestamp: Number(driver.bt || 0) || null,
  })))

  const driverGroups = resources.flatMap((resource) => Object.values(resource.drvrsgr ?? {}).map((group: any) => ({
    id: Number(group.id),
    resourceId: Number(resource.id),
    resourceName: String(resource.nm || ''),
    name: String(group.n || `Grupo ${group.id}`),
    description: String(group.d || ''),
    driverIds: Array.isArray(group.drs) ? group.drs.map(Number) : [],
  })))

  const reportTemplates = resources.flatMap((resource) => Object.values(resource.rep ?? {}).map((template: any) => ({
    id: Number(template.id),
    resourceId: Number(resource.id),
    resourceName: String(resource.nm || ''),
    name: String(template.n || `Relatório ${template.id}`),
    type: String(template.ct || ''),
  })))

  const geofences = resources.flatMap((resource) => Object.values(resource.zl ?? {}).map((zone: any) => ({
    id: Number(zone.id),
    resourceId: Number(resource.id),
    resourceName: String(resource.nm || ''),
    name: String(zone.n || `Geocerca ${zone.id}`),
    description: String(zone.d || ''),
    zoneType: zone.t === 1 ? 'Linha' : zone.t === 2 ? 'Polígono' : zone.t === 3 ? 'Círculo' : 'Zona',
    radiusMeters: Number(zone.w || 0),
  })))

  const trailers = resources.flatMap((resource) => Object.values(resource.trlrs ?? {}).map((trailer: any) => ({
    id: Number(trailer.id),
    resourceId: Number(resource.id),
    resourceName: String(resource.nm || ''),
    name: String(trailer.n || `Atrelado ${trailer.id}`),
    description: String(trailer.d || ''),
    assignedUnitId: Number(trailer.bu || 0) || null,
  })))

  const notifications = (await Promise.all(resources.map(async (resource) => {
    try {
      const items = await wialonRequest<Array<Record<string, any>>>(
        'resource/get_notification_data',
        { itemId: Number(resource.id) },
        session.eid,
        host,
      )
      return (Array.isArray(items) ? items : []).map((notification) => ({
      id: Number(notification.id),
      resourceId: Number(resource.id),
      resourceName: String(resource.nm || ''),
      name: String(notification.n || `Notificação ${notification.id}`),
      text: String(notification.txt || ''),
      disabled: Boolean((Number(notification.fl || 0) & 2) !== 0),
      alarmsCount: Number(notification.ac || 0),
      unitIds: Array.isArray(notification.un) ? notification.un.map(Number) : [],
      triggerType: String(notification.trg?.t || ''),
      actionTypes: Array.isArray(notification.act)
        ? notification.act.map((action: any) => String(action.t || '')).filter(Boolean)
        : [],
      modifiedAt: Number(notification.mt || 0),
      }))
    } catch {
      return []
    }
  }))).flat()

  const scope = credentials?.applyScope ? getFleetScope() : null
  const scopeInfo = {
    active: false,
    resourceNames: scope?.resourceNames ?? [],
    groupNames: scope?.groupNames ?? [],
    unitsBefore: units.length,
    unitsAfter: units.length,
    warnings: [] as string[],
  }

  let scopedUnits = units
  let scopedGroups = groups
  let scopedResources = resources
  if (scope) {
    const resourceIds = new Set(
      resources.filter((resource) => scope.resourceNames.includes(String(resource.nm || '').toLowerCase())).map((resource) => Number(resource.id)),
    )
    const scopedGroupRows = groups.filter((group) => scope.groupNames.includes(String(group.nm || '').toLowerCase()))
    const groupUnitIds = new Set(scopedGroupRows.flatMap((group) => (Array.isArray(group.u) ? group.u.map(Number) : [])))

    for (const name of scope.resourceNames) {
      if (!resources.some((resource) => String(resource.nm || '').toLowerCase() === name)) scopeInfo.warnings.push(`Recurso "${name}" não encontrado na Wialon.`)
    }
    for (const name of scope.groupNames) {
      if (!groups.some((group) => String(group.nm || '').toLowerCase() === name)) scopeInfo.warnings.push(`Grupo "${name}" não encontrado na Wialon.`)
    }

    const canFilterByAccount = resourceIds.size > 0 && units.some((unit) => unit.accountId !== null && unit.accountId !== undefined)
    if (resourceIds.size > 0 && !canFilterByAccount) {
      scopeInfo.warnings.push('A Wialon não devolveu a conta (bact) das unidades; o filtro por recurso não foi aplicado às unidades.')
    }
    const matchesScope = (unit: (typeof units)[number]) =>
      (canFilterByAccount && unit.accountId != null && resourceIds.has(unit.accountId)) || groupUnitIds.has(unit.id)

    if (canFilterByAccount || groupUnitIds.size > 0) {
      scopedUnits = units.filter(matchesScope)
      scopeInfo.active = true
    }
    const keptIds = new Set(scopedUnits.map((unit) => unit.id))
    if (scopeInfo.active) {
      scopedGroups = groups
        .map((group) => ({ ...group, u: (Array.isArray(group.u) ? group.u.map(Number) : []).filter((id: number) => keptIds.has(id)) }))
        .filter((group) => group.u.length > 0)
    }
    if (resourceIds.size > 0) scopedResources = resources.filter((resource) => resourceIds.has(Number(resource.id)))
    scopeInfo.unitsAfter = scopedUnits.length
  }

  const inScopeResource = (resourceId: number) => !scope || scopedResources.some((resource) => Number(resource.id) === resourceId)
  const keepScopedResource = <T extends { resourceId: number }>(rows: T[]) => rows.filter((row) => inScopeResource(row.resourceId))

  return {
    updatedAt: new Date().toISOString(),
    scope: scopeInfo,
    account: { id: Number(session.user?.id || 0), name: String(session.user?.nm || '') },
    units: scopedUnits,
    groups: scopedGroups.map((group) => ({
      id: Number(group.id),
      name: String(group.nm || `Grupo ${group.id}`),
      unitIds: Array.isArray(group.u) ? group.u.map(Number) : [],
    })),
    users: users.map((user) => ({
      id: Number(user.id),
      name: String(user.nm || `Utilizador ${user.id}`),
      lastLogin: Number(user.ld || 0),
    })),
    resources: scopedResources.map((resource) => ({ id: Number(resource.id), name: String(resource.nm || '') })),
    drivers: keepScopedResource(drivers),
    driverGroups: keepScopedResource(driverGroups),
    routes: routes.map((route) => ({
      id: Number(route.id),
      name: String(route.nm || `Rota ${route.id}`),
      description: String(route.rcfg?.descr || ''),
      unitIds: Array.isArray(route.rcfg?.units) ? route.rcfg.units.map(Number) : [],
      checkpoints: Array.isArray(route.rpts) ? route.rpts.map((point: any) => ({
        name: String(point.n || ''), latitude: Number(point.y || 0), longitude: Number(point.x || 0),
      })) : [],
      schedulesCount: Object.keys(route.rs || {}).length,
      ridesCount: Object.keys(route.rr || {}).length,
    })),
    notifications: keepScopedResource(notifications),
    reportTemplates: keepScopedResource(reportTemplates),
    geofences: keepScopedResource(geofences),
    trailers: keepScopedResource(trailers),
  }
}

const WIALON_FLEET_CACHE_MS = 30_000
type FleetData = Awaited<ReturnType<typeof loadWialonFleetData>>
const cachedFleets = new Map<string, { expiresAt: number; data: FleetData }>()
const pendingFleets = new Map<string, Promise<FleetData>>()

export async function getWialonFleetData(
  forceRefresh = false,
  credentials?: WialonCredentials
): Promise<FleetData> {
  const token = (credentials?.token ?? process.env.WIALON_TOKEN)?.trim() || ''
  const cacheKey = `${credentials?.host || ''}:${token}:${credentials?.applyScope ? 'scoped' : 'all'}`
  const cached = cachedFleets.get(cacheKey)
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.data
  const pending = pendingFleets.get(cacheKey)
  if (pending) return pending
  if (forceRefresh) cachedFleets.delete(cacheKey)

  const promise = loadWialonFleetData(credentials).then((data) => {
    cachedFleets.set(cacheKey, { data, expiresAt: Date.now() + WIALON_FLEET_CACHE_MS })
    return data
  }).finally(() => {
    if (pendingFleets.get(cacheKey) === promise) pendingFleets.delete(cacheKey)
  })
  pendingFleets.set(cacheKey, promise)
  return promise
}

export interface WialonReportTable {
  name: string
  headers: string[]
  total: string[]
  rows: string[][]
  /** Número de linhas que a Wialon devolveu para a tabela. */
  rowCount: number
  truncated: boolean
}

export interface ExecuteWialonReportInput {
  resourceId: number
  templateId: number
  /** Unidades (modelos de unidade) ou um único grupo (modelos de grupo). */
  objectIds: number[]
  from: number
  to: number
}

const REPORT_CHUNK = 500
const REPORT_MAX_ROWS_PER_TABLE = 5000

function cellText(cell: unknown) {
  if (cell && typeof cell === 'object') return String((cell as { t?: unknown }).t ?? '')
  return String(cell ?? '')
}

/**
 * Ciclo completo: exec_report → get_result_rows (por blocos) → cleanup_result → logout.
 * Os resultados da Wialon são temporários e ligados à sessão, por isso são sempre lidos
 * na mesma execução e libertados no fim.
 */
export async function executeWialonReport(input: ExecuteWialonReportInput, credentials?: WialonCredentials) {
  const startedAt = Date.now()
  const session = await getWialonSession(credentials)
  const host = credentials?.host
  try {
    const params: Record<string, unknown> = {
      reportResourceId: input.resourceId,
      reportTemplateId: input.templateId,
      reportObjectId: input.objectIds[0],
      reportObjectSecId: 0,
      interval: { from: input.from, to: input.to, flags: 0 },
    }
    if (input.objectIds.length > 1) params.reportObjectIdList = input.objectIds

    const result = await wialonRequest<{ reportResult?: { tables?: Array<Record<string, any>> } }>(
      'report/exec_report',
      params,
      session.eid,
      host,
    )
    const tables = result.reportResult?.tables ?? []
    const populated: WialonReportTable[] = []
    for (let tableIndex = 0; tableIndex < tables.length; tableIndex++) {
      const table = tables[tableIndex]
      const rowCount = Number(table.rows || 0)
      const limit = Math.min(rowCount, REPORT_MAX_ROWS_PER_TABLE)
      const rows: string[][] = []
      for (let from = 0; from < limit; from += REPORT_CHUNK) {
        const to = Math.min(from + REPORT_CHUNK, limit) - 1
        const chunk = await wialonRequest<Array<Record<string, any>>>(
          'report/get_result_rows',
          { tableIndex, indexFrom: from, indexTo: to },
          session.eid,
          host,
        )
        for (const row of Array.isArray(chunk) ? chunk : []) {
          rows.push(Array.isArray(row.c) ? row.c.map(cellText) : [])
        }
      }
      populated.push({
        name: String(table.label || table.name || `Tabela ${tableIndex + 1}`),
        headers: Array.isArray(table.header) ? table.header.map(String) : [],
        total: Array.isArray(table.total) ? table.total.map(String) : [],
        rows,
        rowCount,
        truncated: rowCount > limit,
      })
    }
    return {
      tables: populated,
      durationMs: Date.now() - startedAt,
      rowsTotal: populated.reduce((sum, table) => sum + table.rowCount, 0),
    }
  } finally {
    await wialonRequest('report/cleanup_result', {}, session.eid, host).catch(() => undefined)
    await wialonRequest('core/logout', {}, session.eid, host).catch(() => undefined)
  }
}

/** Compatibilidade com o código anterior (uma só unidade, máx. 250 linhas por tabela). */
export async function runWialonReport(
  input: { resourceId: number; templateId: number; objectId: number; from: number; to: number },
  credentials?: WialonCredentials
) {
  const result = await executeWialonReport(
    { resourceId: input.resourceId, templateId: input.templateId, objectIds: [input.objectId], from: input.from, to: input.to },
    credentials,
  )
  return { tables: result.tables.map((table) => ({ ...table, rows: table.rows.slice(0, 250) })) }
}