export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin } from '@/lib/batches/server'

export const SUGGESTION_URGENCIES = ['low', 'medium', 'high', 'critical'] as const
export const SUGGESTION_STATUSES = ['pending', 'applied', 'dismissed'] as const

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const urgency = cleanText(request.nextUrl.searchParams.get('urgency'))
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin.from('suggestions').select('*').eq('farm_id', farmId)
    if (urgency && (SUGGESTION_URGENCIES as readonly string[]).includes(urgency)) {
      query = query.eq('urgency', urgency)
    }
    if (status && (SUGGESTION_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }

    query = query.order('suggestion_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar sugestões de ajuste.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()
    const admin = getAdmin()

    if (body?.mode === 'analyze') {
      const today = new Date().toISOString().slice(0, 10)
      const [existingRes, alertsRes, deviationsRes, medsRes] = await Promise.all([
        admin.from('suggestions').select('description').eq('farm_id', farmId).eq('status', 'pending'),
        admin.from('alerts').select('alert_title, alert_type').eq('farm_id', farmId).eq('status', 'active').limit(5),
        admin.from('deviations').select('deviation_type, deviation_percentage').eq('farm_id', farmId).eq('status', 'open').limit(5),
        admin.from('medications').select('medication_name, stock_quantity, expiration_date').eq('farm_id', farmId).limit(20),
      ])

      const existingDescriptions = new Set(
        (existingRes.data || []).map((r: { description?: string }) => (r.description || '').toLowerCase())
      )
      const candidates: Array<Record<string, unknown>> = []

      for (const a of alertsRes.data || []) {
        const desc = `Responder ao alerta ativo: ${a.alert_title}`
        if (!existingDescriptions.has(desc.toLowerCase())) {
          candidates.push({
            farm_id: farmId,
            suggestion_date: today,
            suggestion_type: 'Alerta operacional',
            description: desc,
            recommended_action: 'Inspecionar o galpão/lote afetado, registar ação corretiva e atualizar o estado do alerta.',
            urgency: a.alert_type === 'critical' ? 'critical' : 'high',
            status: 'pending',
          })
        }
      }

      for (const d of deviationsRes.data || []) {
        const pct = d.deviation_percentage != null ? ` (${d.deviation_percentage}%)` : ''
        const desc = `Corrigir desvio técnico em ${d.deviation_type}${pct}`
        if (!existingDescriptions.has(desc.toLowerCase())) {
          candidates.push({
            farm_id: farmId,
            suggestion_date: today,
            suggestion_type: 'Ajuste técnico',
            description: desc,
            recommended_action: 'Rever parâmetros de maneio, alimentação ou ambiência e documentar a ação tomada no desvio.',
            urgency: Math.abs(Number(d.deviation_percentage || 0)) >= 15 ? 'high' : 'medium',
            status: 'pending',
          })
        }
      }

      const lowStockMeds = (medsRes.data || []).filter((m: { stock_quantity?: number }) => Number(m.stock_quantity || 0) <= 5)
      if (lowStockMeds.length > 0) {
        const names = lowStockMeds.slice(0, 3).map((m: { medication_name: string }) => m.medication_name).join(', ')
        const desc = `Repor stock baixo de medicamentos (${names})`
        if (!existingDescriptions.has(desc.toLowerCase())) {
          candidates.push({
            farm_id: farmId,
            suggestion_date: today,
            suggestion_type: 'Sanidade / Stock',
            description: desc,
            recommended_action: 'Planear compra de reposição no módulo de Compras / Medicamentos antes do esgotamento.',
            urgency: 'medium',
            status: 'pending',
          })
        }
      }

      if (candidates.length === 0) {
        return NextResponse.json({ created: 0, message: 'Não foram encontradas novas recomendações pendentes nos dados atuais.' })
      }

      const { data: inserted, error: insertErr } = await admin.from('suggestions').insert(candidates).select('*')
      if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 })
      return NextResponse.json({ created: inserted?.length || 0, items: inserted || [] }, { status: 201 })
    }

    const suggestionDate = cleanDate(body.suggestion_date) || new Date().toISOString().slice(0, 10)
    const suggestionType = cleanText(body.suggestion_type) || 'Ajuste operacional'
    const description = cleanText(body.description)
    const recommendedAction = cleanText(body.recommended_action)
    const urgency = cleanText(body.urgency) || 'medium'
    const status = cleanText(body.status) || 'pending'

    if (!description) {
      return NextResponse.json({ error: 'Indique a descrição da sugestão.' }, { status: 400 })
    }
    if (!(SUGGESTION_URGENCIES as readonly string[]).includes(urgency)) {
      return NextResponse.json({ error: 'Nível de urgência inválido.' }, { status: 400 })
    }
    if (!(SUGGESTION_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado de sugestão inválido.' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('suggestions')
      .insert([{
        farm_id: farmId,
        suggestion_date: suggestionDate,
        suggestion_type: suggestionType,
        description,
        recommended_action: recommendedAction,
        urgency,
        status,
      }])
      .select('*')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao guardar sugestão.')
  }
}
