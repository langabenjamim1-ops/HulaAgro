export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedFarmContext } from '@/lib/ai/farm-data'
import { normalizeEggType } from '@/lib/batches/genetics'
import { cleanText, failure, getAdmin } from '@/lib/batches/server'
import { GENETIC_BIRD_TYPES, geneticsError, slugCode } from '@/lib/genetics/server'

// Lista as genéticas da quinta. Por defeito só as ativas; ?all=1 inclui as desativadas.
export async function GET(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const all = request.nextUrl.searchParams.get('all') === '1'
    const admin = getAdmin()

    let query = admin.from('genetics').select('*').eq('farm_id', farmId).order('category', { ascending: true }).order('genetic_name', { ascending: true })
    if (!all) query = query.eq('is_active', true)

    const { data, error } = await query
    if (error) {
      console.error('[genetics] GET:', error)
      return NextResponse.json({ error: geneticsError(error) }, { status: 500 })
    }

    // Quantos lotes usam cada genética (o lote guarda o nome da linhagem).
    const { data: used } = await admin.from('batches').select('genetics').eq('farm_id', farmId)
    const counts = new Map<string, number>()
    for (const row of used || []) {
      const key = String(row.genetics || '').trim().toLowerCase()
      if (key) counts.set(key, (counts.get(key) || 0) + 1)
    }

    return NextResponse.json((data || []).map((item) => ({
      ...item,
      egg_type: normalizeEggType(item.egg_type, item.genetic_name, item.category, item.bird_type),
      bird_image_url: typeof item.bird_image_url === 'string' ? item.bird_image_url : null,
      egg_image_url: typeof item.egg_image_url === 'string' ? item.egg_image_url : null,
      batches_count: counts.get(String(item.genetic_name).toLowerCase()) || 0,
    })))
  } catch (error) {
    return failure(error, 'Falha ao carregar genéticas')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { farmId } = await getAuthenticatedFarmContext()
    const body = await request.json()

    const name = cleanText(body.genetic_name)
    const birdType = cleanText(body.bird_type)
    if (!name) return NextResponse.json({ error: 'Indique o nome da genética.' }, { status: 400 })
    if (birdType && !(GENETIC_BIRD_TYPES as readonly string[]).includes(birdType)) {
      return NextResponse.json({ error: 'Tipo de ave inválido.' }, { status: 400 })
    }

    const baseRecord = {
      farm_id: farmId,
      genetic_name: name,
      genetic_code: cleanText(body.genetic_code) || slugCode(name),
      bird_type: birdType,
      category: cleanText(body.category),
      origin: cleanText(body.origin),
      characteristics: cleanText(body.characteristics),
      is_active: true,
    }
    const detailFields = {
      classification: cleanText(body.classification),
      purpose: cleanText(body.purpose),
      plumage: cleanText(body.plumage),
      comb: cleanText(body.comb),
      legs: cleanText(body.legs),
      beak: cleanText(body.beak),
      body: cleanText(body.body),
      stature: cleanText(body.stature),
      adaptation: cleanText(body.adaptation),
    }
    const mediaRecord = {
      ...baseRecord,
      ...detailFields,
      bird_image_url: cleanText(body.bird_image_url),
      egg_image_url: cleanText(body.egg_image_url),
      egg_type: normalizeEggType(body.egg_type, name, baseRecord.category, birdType),
    }

    const admin = getAdmin()
    let mediaMissing = false
    let detailsMissing = false
    let { data, error } = await admin.from('genetics').insert([mediaRecord]).select().single()
    if (error && (error.code === '42703' || error.code === 'PGRST204' || String(error.message || '').includes('column'))) {
      const msg = String(error.message || '')
      if (['classification', 'purpose', 'plumage', 'comb', 'legs', 'beak', 'body', 'stature', 'adaptation'].some((k) => msg.includes(k))) {
        detailsMissing = true
      }
      const withoutDetails = {
        ...baseRecord,
        bird_image_url: mediaRecord.bird_image_url,
        egg_image_url: mediaRecord.egg_image_url,
        egg_type: mediaRecord.egg_type,
      }
      ;({ data, error } = await admin.from('genetics').insert([withoutDetails]).select().single())
      if (error && (error.code === '42703' || error.code === 'PGRST204' || String(error.message || '').includes('column'))) {
        mediaMissing = true
        ;({ data, error } = await admin.from('genetics').insert([baseRecord]).select().single())
      }
    }
    if (error) {
      console.error('[genetics] POST:', error)
      return NextResponse.json({ error: geneticsError(error) }, { status: error.code === '23505' ? 409 : 400 })
    }
    return NextResponse.json({ ...data, media_columns_missing: mediaMissing, details_columns_missing: detailsMissing }, { status: 201 })
  } catch (error) {
    return failure(error, 'Falha ao criar genética')
  }
}