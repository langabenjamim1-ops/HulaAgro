export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'

export const PURCHASE_STATUSES = ['pending', 'ordered', 'received', 'cancelled'] as const

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const status = cleanText(request.nextUrl.searchParams.get('status'))
    const productType = cleanText(request.nextUrl.searchParams.get('product_type'))
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('purchases')
      .select('*')
      .eq('farm_id', farmId)

    if (status && (PURCHASE_STATUSES as readonly string[]).includes(status)) {
      query = query.eq('status', status)
    }
    if (productType) {
      query = query.eq('product_type', productType)
    }

    query = query.order('purchase_date', { ascending: false }).order('created_at', { ascending: false })
    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[purchases] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar compras.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const purchaseDate = cleanDate(body.purchase_date) || todayISO()
    const supplierName = cleanText(body.supplier_name)
    const productType = cleanText(body.product_type)
    const quantity = toNumber(body.quantity)
    const unit = cleanText(body.unit) || 'un'
    const unitCost = toNumber(body.unit_cost) ?? 0
    const providedTotal = toNumber(body.total_cost)
    const totalCost =
      providedTotal !== null
        ? providedTotal
        : quantity !== null
          ? Math.round(quantity * unitCost * 100) / 100
          : 0
    const currency = (cleanText(body.currency) || 'MZN').toUpperCase().slice(0, 3)
    const deliveryDate = cleanDate(body.delivery_date)
    const status = cleanText(body.status) || 'received'
    const notes = cleanText(body.notes)

    if (!supplierName) {
      return NextResponse.json({ error: 'Indique o nome do fornecedor.' }, { status: 400 })
    }
    if (!productType) {
      return NextResponse.json({ error: 'Indique o tipo ou descrição do produto.' }, { status: 400 })
    }
    if (quantity === null || quantity <= 0) {
      return NextResponse.json({ error: 'A quantidade deve ser maior que 0.' }, { status: 400 })
    }
    if (unitCost < 0 || totalCost < 0) {
      return NextResponse.json({ error: 'Os valores não podem ser negativos.' }, { status: 400 })
    }
    if (!(PURCHASE_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'Estado da compra inválido.' }, { status: 400 })
    }

    const admin = getAdmin()
    const { data, error } = await admin
      .from('purchases')
      .insert([{
        farm_id: farmId,
        purchase_date: purchaseDate,
        supplier_name: supplierName,
        product_type: productType,
        quantity,
        unit,
        unit_cost: unitCost,
        total_cost: totalCost,
        currency,
        delivery_date: deliveryDate,
        status,
        notes,
      }])
      .select('*')
      .single()

    if (error) {
      console.error('[purchases] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Opcionalmente lança também em Custos quando pedido pelo cliente
    if (body.record_in_costs === true && totalCost > 0) {
      const costType = cleanText(body.cost_type) || 'operational'
      await admin.from('cost_records').insert([{
        farm_id: farmId,
        record_date: purchaseDate,
        cost_type: costType,
        description: `Compra: ${productType} (${quantity} ${unit})`,
        amount: totalCost,
        currency,
        supplier_name: supplierName,
        notes,
      }])
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar compra.')
  }
}
