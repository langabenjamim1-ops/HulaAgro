import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { failure, getAdmin, lossTotals, withStats } from '@/lib/batches/server'

export const dynamic = 'force-dynamic'

type SummaryResult<T> = {
  data: T[] | null
  error: { message: string; code?: string } | null
}

function rowsOrEmpty<T>(name: string, result: SummaryResult<T>): T[] {
  if (result.error) {
    console.error(`GET /api/dashboard/summary: consulta de ${name} falhou:`, result.error.message, result.error.code)
    return []
  }

  return result.data ?? []
}


const PAGE = 1000

/** O Supabase devolve no máximo 1000 linhas por pedido: para períodos longos (1 ano, "Tudo") lê por páginas, até 10 000 linhas. */
async function fetchAll<T>(make: (from: number, to: number) => PromiseLike<SummaryResult<T>>, maxPages = 10): Promise<SummaryResult<T>> {
  const rows: T[] = []
  for (let page = 0; page < maxPages; page++) {
    const result = await make(page * PAGE, page * PAGE + PAGE - 1)
    if (result.error) return { data: page > 0 ? rows : null, error: result.error }
    const chunk = result.data ?? []
    rows.push(...chunk)
    if (chunk.length < PAGE) break
  }
  return { data: rows, error: null }
}

export async function GET(request: NextRequest) {
  try {
    // Todas as leituras são da quinta autenticada. Antes usava a chave anon sem filtro: devolvia vazio (ou dados de outra quinta).
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()
    const rawFrom = request.nextUrl.searchParams.get('from')
    const from = rawFrom && /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
    const rawTo = request.nextUrl.searchParams.get('to')
    const to = rawTo && /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : new Date().toISOString().slice(0, 10)

    const batchesRes = await admin.from('batches').select('id,batch_code,status,birds_count,bird_type').eq('farm_id', farmId).limit(1000)
    const batchRows = rowsOrEmpty('lotes', batchesRes as SummaryResult<{ id: string; batch_code: string | null; status: string; birds_count: number; bird_type: string }>)
    const batchIds = batchRows.map((batch) => batch.id)
    const totals = await lossTotals(admin, batchIds)
    // alive_count = aves iniciais − baixas (batch_losses). É esta a base da taxa de postura e de mortalidade.
    const batches = batchRows.map((batch) => withStats(batch, totals[batch.id]))

    const [production, losses, managementRes, costs, nutrition, alerts, latest, classificationsRes] = await Promise.all([
      fetchAll((a, b) => admin.from('production_records').select('batch_id,record_date,eggs_produced,mortality_count,feed_consumption').eq('farm_id', farmId).gte('record_date', from).order('record_date', { ascending: false }).order('id').range(a, b)),
      fetchAll((a, b) => admin.from('batch_losses').select('batch_id,loss_date,quantity,loss_type').eq('farm_id', farmId).eq('loss_type', 'mortality').gte('loss_date', from).order('loss_date', { ascending: false }).order('id').range(a, b)),
      fetchAll((a, b) => admin.from('daily_management_records').select('batch_id,record_date,mortality_count,batch_loss_id,water_consumption_liters,water_quality_status,average_weight_grams,weight_uniformity,bird_activity,feed_consumption_status,notes').eq('farm_id', farmId).gte('record_date', from).lte('record_date', to).order('record_date', { ascending: false }).order('id').range(a, b)),
      fetchAll((a, b) => admin.from('cost_records').select('batch_id,record_date,amount,cost_type').eq('farm_id', farmId).gte('record_date', from).order('record_date', { ascending: false }).order('id').range(a, b)),
      fetchAll((a, b) => admin.from('nutrition_records').select('batch_id,record_date,consumption_kg').eq('farm_id', farmId).gte('record_date', from).order('record_date', { ascending: false }).order('id').range(a, b)),
      admin.from('alerts').select('id,alert_type,alert_title,alert_message,status,created_at').eq('farm_id', farmId).eq('status', 'active').order('created_at', { ascending: false }).limit(30),
      admin.from('production_records').select('record_date').eq('farm_id', farmId).order('record_date', { ascending: false }).limit(1),
      fetchAll((a, b) => admin.from('flock_classifications').select('batch_id,classification_date,classification_type,total_birds,classification_details,batches!inner(farm_id,bird_type)').eq('batches.farm_id', farmId).gte('classification_date', from).lte('classification_date', to).order('classification_date', { ascending: false }).order('id').range(a, b)),
    ])

    // Último dia com registos de produção. Só é preciso ir buscá-lo quando
    // fica fora da janela já carregada (ex.: ninguém registou há mais de 7 dias).
    let lastDay: unknown[] = []
    const latestDate = rowsOrEmpty('último registo', latest as SummaryResult<{ record_date: string }>)[0]?.record_date
    if (latestDate && String(latestDate) < from) {
      const lastDayResult = await admin
        .from('production_records')
        .select('batch_id,record_date,eggs_produced,mortality_count')
        .eq('farm_id', farmId)
        .eq('record_date', latestDate)
        .limit(200)
      lastDay = rowsOrEmpty('último dia de produção', lastDayResult)
    }

    const management = rowsOrEmpty('gestão diária', managementRes as SummaryResult<Record<string, unknown> & { batch_id: string | null; record_date: string; mortality_count: number | null; batch_loss_id: string | null }>)
    // Os registos novos já têm a mortalidade em batch_losses; só os antigos sem vínculo entram no fallback.
    const legacyDaily = management.filter((row) => !row.batch_loss_id && Number(row.mortality_count) > 0)

    // O painel compara a mortalidade da produção com a de "daily" dia a dia (máximo, não soma).
    // "daily" passa a ser batch_losses + manejo antigo, e a produção nova já está também em batch_losses.
    const daily = [
      ...rowsOrEmpty('baixas', losses as SummaryResult<{ batch_id: string | null; loss_date: string; quantity: number }>).map((row) => ({ batch_id: row.batch_id, record_date: row.loss_date, mortality_count: row.quantity })),
      ...legacyDaily.map((row) => ({ batch_id: row.batch_id, record_date: row.record_date, mortality_count: row.mortality_count ?? 0 })),
    ]
    const classifications = rowsOrEmpty('classificações', classificationsRes as SummaryResult<Record<string, unknown> & { batches?: { bird_type?: string } | null }>).map(({ batches: batch, ...row }) => ({
      ...row,
      bird_type: batch?.bird_type ?? null,
    }))

    return NextResponse.json({
      batches,
      production: rowsOrEmpty('produção', production),
      management,
      classifications,
      daily,
      costs: rowsOrEmpty('custos', costs as SummaryResult<unknown>),
      nutrition: rowsOrEmpty('nutrição', nutrition as SummaryResult<unknown>),
      alerts: rowsOrEmpty('alertas', alerts),
      lastDay,
    })
  } catch (error) {
    return failure(error, 'Falha ao carregar o resumo do painel')
  }
}