export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'
import { suppliersDbError } from '../route'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { id } = await params
    const body = await request.json()

    const supplierName = cleanText(body.supplier_name)
    if (!supplierName) {
      return NextResponse.json({ error: 'Indique o nome do fornecedor.' }, { status: 400 })
    }

    const { data, error } = await getAdmin()
      .from('suppliers')
      .update({
        supplier_name: supplierName,
        category: cleanText(body.category),
        phone: cleanText(body.phone),
        email: cleanText(body.email),
        location: cleanText(body.location),
        nuit: cleanText(body.nuit),
        notes: cleanText(body.notes),
        is_active: body.is_active !== false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('farm_id', farmId)
      .select('*')
      .maybeSingle()

    if (error) return NextResponse.json({ error: suppliersDbError(error) }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Fornecedor não encontrado.' }, { status: 404 })

    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao atualizar fornecedor.')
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
      .from('suppliers')
      .delete()
      .eq('id', id)
      .eq('farm_id', farmId)

    if (error) return NextResponse.json({ error: suppliersDbError(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return failure(error, 'Falha ao eliminar fornecedor.')
  }
}
