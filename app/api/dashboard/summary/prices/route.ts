export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { bad } from '@/lib/batches/records'
import { failure, getAdmin, toNumber } from '@/lib/batches/server'

const FIELDS = [
  { key: 'egg_price', label: 'Preço do ovo' },
  { key: 'broiler_price_kg', label: 'Preço do kg de frango de corte' },
  { key: 'layer_bird_value', label: 'Valor da galinha' },
] as const

const MISSING_TABLE = 'Falta criar a tabela de preços. Execute o ficheiro 05_farm_prices.sql no Supabase (SQL Editor) e tente de novo.'

function tableMissing(error: { code?: string; message: string }) {
  return error.code === '42P01' || error.code === 'PGRST205' || /farm_prices/.test(error.message)
}

// Preços de referência da quinta autenticada (usados para valorizar ganhos e perdas no painel).
export async function GET() {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const { data, error } = await getAdmin().from('farm_prices').select('egg_price,broiler_price_kg,layer_bird_value').eq('farm_id', farmId).maybeSingle()
    if (error) {
      console.error('[dashboard/prices] GET:', error)
      return bad(tableMissing(error) ? MISSING_TABLE : error.message, 500)
    }
    return NextResponse.json(data ?? { egg_price: null, broiler_price_kg: null, layer_bird_value: null })
  } catch (error) {
    return failure(error, 'Falha ao carregar os preços')
  }
}

// Grava os preços. Campo vazio = sem preço definido. O farm_id vem sempre da sessão.
export async function PUT(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Pedido inválido.')

    const values: Record<string, number | null> = {}
    for (const { key, label } of FIELDS) {
      const raw = (body as Record<string, unknown>)[key]
      const value = typeof raw === 'string' ? toNumber(raw.replace(',', '.')) : toNumber(raw)
      const empty = raw === '' || raw === null || raw === undefined
      if (!empty && (value === null || value < 0 || value > 10_000_000)) return bad(`${label}: indique um número igual ou maior que 0.`)
      values[key] = empty ? null : value
    }

    const { data, error } = await getAdmin()
      .from('farm_prices')
      .upsert({ farm_id: farmId, ...values, updated_at: new Date().toISOString() }, { onConflict: 'farm_id' })
      .select('egg_price,broiler_price_kg,layer_bird_value')
      .single()
    if (error) {
      console.error('[dashboard/prices] PUT:', error)
      return bad(tableMissing(error) ? MISSING_TABLE : error.message, 500)
    }
    return NextResponse.json(data)
  } catch (error) {
    return failure(error, 'Falha ao guardar os preços')
  }
}