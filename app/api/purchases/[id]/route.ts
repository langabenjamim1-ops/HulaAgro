export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber, todayISO } from '@/lib/batches/server'
import { PURCHASE_STATUSES } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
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

    if (!supplierName || !productType) {
      return NextResponse.json({ error: 'Indique o fornecedor e o produto.' }, { status: 400 })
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

    const { data, error } = await getAdmin()
      .from('purchases')
      .update({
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
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Compra não encontrada.' }, { status: 404 })

    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar compra.')
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const { error } = await getAdmin()
      .from('purchases')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar compra.')
  }
}
