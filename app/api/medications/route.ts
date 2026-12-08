export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getApiPage } from '@/lib/api-pagination'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { cleanDate, cleanText, failure, getAdmin, toNumber } from '@/lib/batches/server'

export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const page = getApiPage(request)
    const admin = getAdmin()

    let query = admin
      .from('medications')
      .select('*')
      .eq('farm_id', farmId)
      .order('medication_name', { ascending: true })

    if (page) query = query.range(page.offset, page.offset + page.limit - 1)

    const { data, error } = await query
    if (error) {
      console.error('[medications] GET:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data || [])
  } catch (error) {
    return failure(error, 'Falha ao carregar medicamentos.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const medicationName = cleanText(body.medication_name)
    const activeComponent = cleanText(body.active_component)
    const dosagePerBird = toNumber(body.dosage_per_bird)
    const unit = cleanText(body.unit) || 'ml'
    const storageTemperature = cleanText(body.storage_temperature)
    const expirationDate = cleanDate(body.expiration_date)
    const stockQuantity = toNumber(body.stock_quantity) ?? 0
    const costPerUnit = toNumber(body.cost_per_unit) ?? 0
    const currency = cleanText(body.currency) || 'MZN'
    const notes = cleanText(body.notes)

    if (!medicationName) {
      return NextResponse.json({ error: 'Indique o nome do medicamento.' }, { status: 400 })
    }
    if (dosagePerBird !== null && dosagePerBird < 0) {
      return NextResponse.json({ error: 'A dosagem por ave não pode ser negativa.' }, { status: 400 })
    }
    if (stockQuantity < 0 || costPerUnit < 0) {
      return NextResponse.json({ error: 'O stock e o custo unitário não podem ser negativos.' }, { status: 400 })
    }

    const admin = getAdmin()
    const { data, error } = await admin
      .from('medications')
      .insert([{
        farm_id: farmId,
        medication_name: medicationName,
        active_component: activeComponent,
        dosage_per_bird: dosagePerBird,
        unit,
        storage_temperature: storageTemperature,
        expiration_date: expirationDate,
        stock_quantity: stockQuantity,
        cost_per_unit: costPerUnit,
        currency,
        notes,
      }])
      .select('*')
      .single()

    if (error) {
      console.error('[medications] POST:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao registar medicamento.')
  }
}
