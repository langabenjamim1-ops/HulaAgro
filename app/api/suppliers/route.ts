export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'

export function suppliersDbError(error: { code?: string; message?: string }) {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return 'A tabela suppliers ainda não existe no Supabase. Execute supabase/migrations/15_suppliers.sql no SQL Editor.'
  }
  if (error.code === '23505') {
    return 'Já existe um fornecedor com este nome nesta exploração.'
  }
  return error.message || 'Erro na base de dados de fornecedores.'
}

export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const admin = getAdmin()

    const [suppliersRes, purchasesRes, costsRes] = await Promise.all([
      admin.from('suppliers').select('*').eq('farm_id', farmId).order('supplier_name', { ascending: true }),
      admin.from('purchases').select('supplier_name, total_cost, purchase_date').eq('farm_id', farmId),
      admin.from('cost_records').select('supplier_name, amount, record_date').eq('farm_id', farmId),
    ])

    if (suppliersRes.error) {
      return NextResponse.json({ error: suppliersDbError(suppliersRes.error) }, { status: 500 })
    }

    const statsByName = new Map<string, { purchasesCount: number; totalSpent: number; lastDate: string }>()
    for (const p of purchasesRes.data || []) {
      const key = (p.supplier_name || '').trim().toLowerCase()
      if (!key) continue
      const cur = statsByName.get(key) || { purchasesCount: 0, totalSpent: 0, lastDate: '' }
      cur.purchasesCount += 1
      cur.totalSpent += Number(p.total_cost || 0)
      if (p.purchase_date && p.purchase_date > cur.lastDate) cur.lastDate = p.purchase_date
      statsByName.set(key, cur)
    }
    for (const c of costsRes.data || []) {
      const key = (c.supplier_name || '').trim().toLowerCase()
      if (!key) continue
      const cur = statsByName.get(key) || { purchasesCount: 0, totalSpent: 0, lastDate: '' }
      cur.purchasesCount += 1
      cur.totalSpent += Number(c.amount || 0)
      if (c.record_date && c.record_date > cur.lastDate) cur.lastDate = c.record_date
      statsByName.set(key, cur)
    }

    const enriched = (suppliersRes.data || []).map((row) => {
      const stats = statsByName.get((row.supplier_name || '').trim().toLowerCase()) || {
        purchasesCount: 0,
        totalSpent: 0,
        lastDate: '',
      }
      return {
        ...row,
        purchases_count: stats.purchasesCount,
        total_spent: Math.round(stats.totalSpent * 100) / 100,
        last_purchase_date: stats.lastDate || null,
      }
    })

    return NextResponse.json(enriched)
  } catch (error) {
    return failure(error, 'Falha ao carregar fornecedores.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const supplierName = cleanText(body.supplier_name)
    const category = cleanText(body.category)
    const phone = cleanText(body.phone)
    const email = cleanText(body.email)
    const location = cleanText(body.location)
    const nuit = cleanText(body.nuit)
    const notes = cleanText(body.notes)

    if (!supplierName) {
      return NextResponse.json({ error: 'Indique o nome do fornecedor.' }, { status: 400 })
    }

    const { data, error } = await getAdmin()
      .from('suppliers')
      .insert([{
        farm_id: farmId,
        supplier_name: supplierName,
        category,
        phone,
        email,
        location,
        nuit,
        notes,
        is_active: true,
      }])
      .select('*')
      .single()

    if (error) {
      return NextResponse.json({ error: suppliersDbError(error) }, { status: 500 })
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar fornecedor.')
  }
}
