import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { getAdmin } from '@/lib/batches/server'
import { resolveFarmWialonAccount } from '@/lib/environment/wialon-farm'
import { runWialonReport } from '@/lib/wialon'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { resolved } = await resolveFarmWialonAccount(getAdmin(), farmId, 'fleet')
    if (!resolved) {
      return NextResponse.json(
        { ok: false, error: 'Nenhuma conta de rastreamento configurada para esta exploração.' },
        { status: 503 }
      )
    }

    const body = await request.json()
    const resourceId = Number(body.resourceId)
    const templateId = Number(body.templateId)
    const objectId = Number(body.objectId)
    const from = Number(body.from)
    const to = Number(body.to)
    const maxRangeSeconds = 90 * 24 * 60 * 60

    if (![resourceId, templateId, objectId, from, to].every(Number.isFinite)
      || [resourceId, templateId, objectId].some((value) => value <= 0)
      || from <= 0 || to <= from || to - from > maxRangeSeconds) {
      return NextResponse.json({ error: 'Parâmetros de relatório inválidos; o intervalo máximo é 90 dias.' }, { status: 400 })
    }

    return NextResponse.json({
      ok: true,
      ...(await runWialonReport(
        { resourceId, templateId, objectId, from, to },
        { token: resolved.token, host: resolved.host }
      )),
    })
  } catch (error) {
    console.error('[Fleet] POST /api/wialon/reports:', error)
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Falha ao gerar relatório da frota.',
      },
      { status: 502 }
    )
  }
}
