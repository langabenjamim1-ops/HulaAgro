import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { executeWialonReport } from '@/lib/wialon'
import { fleetCredentials, getFarmFleet } from '@/lib/wialon-farm-fleet'

export const dynamic = 'force-dynamic'

const MAX_RANGE_SECONDS = 90 * 24 * 60 * 60

function positiveInt(value: unknown) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now()
  let farmId = ''
  let userId = ''
  const admin = getAdmin()
  const run: {
    resourceId: number
    templateId: number
    templateName: string
    mode: 'units' | 'group'
    objects: Array<{ id: number; name: string }>
    from: number
    to: number
  } = { resourceId: 0, templateId: 0, templateName: '', mode: 'units', objects: [], from: 0, to: 0 }

  const saveHistory = async (status: 'success' | 'error', extra: { tables?: number; rows?: number; error?: string }) => {
    if (!farmId || !run.templateId) return false
    const { error } = await admin.from('wialon_report_runs').insert({
      farm_id: farmId,
      user_id: userId || null,
      resource_id: run.resourceId,
      template_id: run.templateId,
      template_name: run.templateName,
      object_mode: run.mode,
      objects: run.objects,
      period_from: new Date(run.from * 1000).toISOString(),
      period_to: new Date(run.to * 1000).toISOString(),
      status,
      duration_ms: Date.now() - startedAt,
      tables_count: extra.tables ?? null,
      rows_count: extra.rows ?? null,
      error_message: extra.error ? extra.error.slice(0, 500) : null,
    })
    if (error) console.error('[Fleet] histórico de relatórios não guardado:', error.message)
    return !error
  }

  try {
    const context = await getAuthenticatedFarmContext()
    farmId = context.farmId
    userId = context.userId
    const { resolved } = await resolveFarmWialonAccount(admin, farmId, 'fleet')
    if (!resolved) {
      return NextResponse.json(
        { ok: false, error: 'Nenhuma conta de rastreamento configurada para esta exploração.' },
        { status: 503 },
      )
    }
    const creds = fleetCredentials(resolved)

    const body = await request.json()
    const resourceId = positiveInt(body.resourceId)
    const templateId = positiveInt(body.templateId)
    const from = Number(body.from)
    const to = Number(body.to)
    const mode: 'units' | 'group' = body.mode === 'group' ? 'group' : 'units'

    if (!resourceId || !templateId || !Number.isFinite(from) || !Number.isFinite(to) || from <= 0 || to <= from || to - from > MAX_RANGE_SECONDS) {
      return NextResponse.json({ ok: false, error: 'Parâmetros de relatório inválidos; o intervalo máximo é 90 dias.' }, { status: 400 })
    }

    // O modelo e os objetos têm de existir na frota visível (já filtrada pelo âmbito configurado).
    const fleet = await getFarmFleet(admin, farmId, resolved)
    const template = fleet.reportTemplates.find((item) => item.id === templateId && item.resourceId === resourceId)
    if (!template) {
      return NextResponse.json({ ok: false, error: 'Modelo de relatório não encontrado nesta conta da frota.' }, { status: 404 })
    }
    run.resourceId = resourceId
    run.templateId = templateId
    run.templateName = template.name
    run.mode = mode
    run.from = from
    run.to = to

    let objectIds: number[] = []
    if (template.type === 'avl_unit_group') {
      const group = fleet.groups.find((item) => item.id === positiveInt(body.groupId))
      if (!group) return NextResponse.json({ ok: false, error: 'Este modelo é de grupo: escolha um grupo de unidades.' }, { status: 400 })
      objectIds = [group.id]
      run.mode = 'group'
      run.objects = [{ id: group.id, name: group.name }]
    } else if (template.type === 'avl_unit') {
      const wanted: number[] = mode === 'group'
        ? (fleet.groups.find((item) => item.id === positiveInt(body.groupId))?.unitIds ?? [])
        : (Array.isArray(body.unitIds) ? body.unitIds.map(Number) : [])
      const known = new Map(fleet.units.map((unit) => [unit.id, unit.name]))
      objectIds = [...new Set(wanted)].filter((id) => known.has(id))
      if (!objectIds.length) {
        return NextResponse.json({ ok: false, error: 'Selecione pelo menos uma viatura (ou um grupo com viaturas).' }, { status: 400 })
      }
      if (objectIds.length > 100) {
        return NextResponse.json({ ok: false, error: 'Selecione no máximo 100 viaturas por execução.' }, { status: 400 })
      }
      run.objects = objectIds.map((id) => ({ id, name: known.get(id) ?? `#${id}` }))
    } else {
      return NextResponse.json(
        { ok: false, error: `Este tipo de modelo (${template.type || 'desconhecido'}) ainda não é suportado no Hula Agro.` },
        { status: 400 },
      )
    }

    const result = await executeWialonReport({ resourceId, templateId, objectIds, from, to }, creds)
    const historySaved = await saveHistory('success', { tables: result.tables.length, rows: result.rowsTotal })
    return NextResponse.json({
      ok: true,
      executedAt: new Date().toISOString(),
      template: { id: template.id, name: template.name, resourceName: template.resourceName, type: template.type },
      durationMs: result.durationMs,
      rowsTotal: result.rowsTotal,
      tables: result.tables,
      historySaved,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao gerar relatório da frota.'
    console.error('[Fleet] POST /api/wialon/reports:', message)
    await saveHistory('error', { error: message })
    return NextResponse.json({ ok: false, error: message }, { status: 502 })
  }
}