import { cleanText } from '@/lib/batches/server'
import { gradesTotal, type Grade } from '@/lib/classification'

/** Valida e normaliza a lista de classes recebida do cliente. */
export function parseGrades(input: unknown): { grades?: Grade[]; error?: string } {
  if (!Array.isArray(input) || !input.length) return { error: 'Indique pelo menos uma classe com quantidade.' }
  const grades: Grade[] = []
  for (const item of input.slice(0, 20)) {
    const name = cleanText((item as { name?: unknown })?.name)
    const quantity = Number((item as { quantity?: unknown })?.quantity ?? 0)
    if (!name) return { error: 'Todas as classes precisam de um nome.' }
    if (!Number.isInteger(quantity) || quantity < 0) return { error: `Quantidade inválida em «${name}». Use números inteiros, sem negativos.` }
    const rawPrice = (item as { price?: unknown })?.price
    const normalizedPrice = typeof rawPrice === 'string' ? rawPrice.trim() : rawPrice
    let price: number | undefined
    if (normalizedPrice !== undefined && normalizedPrice !== null && normalizedPrice !== '') {
      const value = Number(normalizedPrice)
      if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return { error: `Preço inválido em «${name}». Use um valor entre 0 e 1 000 000 MZN.` }
      price = Math.round(value * 10000) / 10000
    }
    grades.push({ name: name.slice(0, 60), quantity, ...(price !== undefined ? { price } : {}) })
  }
  if (gradesTotal(grades) <= 0) return { error: 'O total classificado tem de ser maior que 0.' }
  return { grades }
}

export const CULL_CRITERION = 'bird-quality'
export const CULL_GRADE = 'Refugo'

/** Quantidade de aves de refugo numa classificação de qualidade de aves (0 nos outros casos). */
export function cullQuantity(criterionId: string | null | undefined, grades: Grade[]) {
  if (criterionId !== CULL_CRITERION) return 0
  return grades.find((grade) => grade.name === CULL_GRADE)?.quantity ?? 0
}
