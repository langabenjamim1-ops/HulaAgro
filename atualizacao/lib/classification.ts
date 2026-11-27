// Critérios, classes e utilitários da classificação de bandos (seguro para browser e servidor).
// Os valores são referências comuns do sector; ajuste-os ao seu mercado e à linhagem.

export const CLASSIFICATION_TYPES = ['eggs', 'birds'] as const
export type ClassificationType = (typeof CLASSIFICATION_TYPES)[number]

export const CLASSIFICATION_TYPE_LABELS: Record<string, string> = { eggs: 'Ovos', birds: 'Aves' }

/** `price` = preço de venda de CADA unidade da classe (por ovo ou por ave), em MZN. Opcional. */
export type Grade = { name: string; quantity: number; price?: number }

export type ClassOption = {
  name: string
  /** Faixa em gramas: `min` inclusivo, `max` exclusivo. Só para critérios por peso. */
  min?: number
  max?: number
  /** O que significa, em linguagem simples. */
  meaning: string
  /** Para que serve / destino habitual. */
  use: string
}

export type Criterion = {
  id: string
  type: ClassificationType
  label: string
  /** Pergunta simples que o utilizador responde ao escolher este critério. */
  question: string
  /** Como fazer na prática. */
  howTo: string
  byWeight: boolean
  options: ClassOption[]
}

export const CRITERIA: Criterion[] = [
  {
    id: 'egg-size', type: 'eggs', label: 'Tamanho (peso do ovo)', byWeight: true,
    question: 'Quão grandes são os ovos?',
    howTo: 'Pese alguns ovos numa balança de cozinha (em gramas) e cole os pesos, ou conte os ovos por tamanho com um calibrador.',
    options: [
      { name: 'Pequeno', max: 53, meaning: 'Menos de 53 g. Comum em galinhas muito jovens, no início da postura.', use: 'Preço mais baixo; venda a granel ou indústria.' },
      { name: 'Médio', min: 53, max: 63, meaning: 'De 53 a menos de 63 g. O tamanho mais procurado.', use: 'Venda normal em mercado e supermercado.' },
      { name: 'Grande', min: 63, max: 73, meaning: 'De 63 a menos de 73 g.', use: 'Venda normal, melhor preço.' },
      { name: 'Extra grande', min: 73, meaning: '73 g ou mais. Típico de galinhas mais velhas.', use: 'Melhor preço; embalagem própria.' },
    ],
  },
  {
    id: 'egg-color', type: 'eggs', label: 'Cor da casca', byWeight: false,
    question: 'Que cor tem a casca?',
    howTo: 'Olhe para os ovos à luz do dia e conte por cor. A cor depende da linhagem, não da qualidade.',
    options: [
      { name: 'Branco', meaning: 'Casca branca.', use: 'Depende da preferência do mercado.' },
      { name: 'Creme', meaning: 'Casca clara, entre branco e castanho.', use: 'Venda normal.' },
      { name: 'Castanho claro', meaning: 'Casca castanha clara.', use: 'Muito procurado em vários mercados.' },
      { name: 'Castanho escuro', meaning: 'Casca castanha escura.', use: 'Alguns clientes pagam mais.' },
    ],
  },
  {
    id: 'egg-quality', type: 'eggs', label: 'Qualidade da casca', byWeight: false,
    question: 'Os ovos estão inteiros e limpos?',
    howTo: 'Examine a casca ao pegar em cada ovo. Se possível, use uma lâmpada para ver fissuras.',
    options: [
      { name: 'Categoria A', meaning: 'Inteiro, limpo, sem fissuras.', use: 'Venda ao consumidor.' },
      { name: 'Categoria B', meaning: 'Inteiro, mas ligeiramente sujo, manchado ou com casca rugosa.', use: 'Venda mais barata ou uso próprio.' },
      { name: 'Fissurado', meaning: 'Tem fissura fina; o conteúdo ainda não saiu.', use: 'Usar depressa (indústria ou cozinha).' },
      { name: 'Partido', meaning: 'Casca partida, conteúdo a sair.', use: 'Perda. Veja se há manuseio brusco ou apanha demasiado tarde.' },
      { name: 'Casca mole ou deformada', meaning: 'Casca fina, mole ou com forma estranha.', use: 'Perda. Pode indicar falta de cálcio, stress ou doença.' },
    ],
  },
  {
    id: 'bird-weight', type: 'birds', label: 'Peso da ave', byWeight: true,
    question: 'Quanto pesam as aves?',
    howTo: 'Pese uma amostra de aves (cerca de 5% do lote) e cole os pesos em gramas. O sistema conta por classe.',
    options: [
      { name: 'Abaixo do padrão', max: 1500, meaning: 'Menos de 1,5 kg. Atraso de crescimento.', use: 'Rever alimentação, sanidade e densidade. Vender à parte.' },
      { name: 'Leve', min: 1500, max: 2000, meaning: 'De 1,5 a menos de 2,0 kg.', use: 'Mercado de aves pequenas.' },
      { name: 'Padrão', min: 2000, max: 2500, meaning: 'De 2,0 a menos de 2,5 kg. O peso mais procurado.', use: 'Venda normal.' },
      { name: 'Pesado', min: 2500, meaning: '2,5 kg ou mais.', use: 'Melhor preço por ave; cuidado com o acabamento.' },
    ],
  },
  {
    id: 'bird-quality', type: 'birds', label: 'Qualidade / estado da ave', byWeight: false,
    question: 'Em que estado estão as aves?',
    howTo: 'Observe cada ave: penas, pernas, olhos, feridas e movimento. Conte por categoria.',
    options: [
      { name: 'Primeira', meaning: 'Saudável, sem defeitos, pronta para venda.', use: 'Venda ao melhor preço.' },
      { name: 'Segunda', meaning: 'Pequenos defeitos: penas em falta, arranhões, ligeiramente magra.', use: 'Venda a preço reduzido.' },
      { name: 'Refugo', meaning: 'Doente, ferida grave, deformidade ou muito fraca.', use: 'Retirar do lote. Registe também como baixa (descarte) e avise a sanidade.' },
    ],
  },
]

export function criterionById(id?: string | null) {
  return CRITERIA.find((criterion) => criterion.id === id) ?? null
}

export function defaultCriterion(type: ClassificationType) {
  return CRITERIA.find((criterion) => criterion.type === type)!
}

export function typeLabel(value?: string | null) {
  return (value && CLASSIFICATION_TYPE_LABELS[value]) || value || '—'
}

/** Classe correspondente a um peso em gramas, ou null se o critério não for por peso. */
export function classifyWeight(criterion: Criterion, grams: number): string | null {
  if (!criterion.byWeight || !Number.isFinite(grams)) return null
  const option = criterion.options.find((item) => grams >= (item.min ?? -Infinity) && grams < (item.max ?? Infinity))
  return option?.name ?? null
}

/**
 * Lê pesos colados pelo utilizador. Separadores: espaços, linhas ou «;». A vírgula conta como decimal.
 * Nas aves, valores abaixo de 20 são tratados como kg (por exemplo 2,1 = 2100 g).
 */
export function parseWeights(text: string, type: ClassificationType) {
  return text
    .split(/[\s;]+/)
    .map((part) => Number(part.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => (type === 'birds' && value < 20 ? value * 1000 : value))
}

/** Lê `classification_details` com tolerância a registos antigos (sem critério ou sem classes). */
export function readGrades(details: unknown): Grade[] {
  const raw = details && typeof details === 'object' ? (details as { grades?: unknown }).grades : null
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const name = item && typeof item === 'object' ? (item as { name?: unknown }).name : null
    const quantity = item && typeof item === 'object' ? Number((item as { quantity?: unknown }).quantity) : NaN
    const rawPrice = item && typeof item === 'object' ? (item as { price?: unknown }).price : null
    const price = rawPrice === null || rawPrice === undefined || rawPrice === '' ? NaN : Number(rawPrice)
    if (typeof name !== 'string' || !Number.isFinite(quantity)) return []
    return [Number.isFinite(price) && price >= 0 ? { name, quantity, price } : { name, quantity }]
  })
}

export function readCriterionId(details: unknown): string | null {
  const id = details && typeof details === 'object' ? (details as { criterion?: unknown }).criterion : null
  return typeof id === 'string' ? id : null
}

export function gradesTotal(grades: Grade[]) {
  return grades.reduce((sum, grade) => sum + grade.quantity, 0)
}

/** Valor total (quantidade × preço) das classes que têm preço. */
export function gradesValue(grades: Grade[]) {
  return grades.reduce((sum, grade) => sum + (grade.price !== undefined ? grade.quantity * grade.price : 0), 0)
}

/** Há pelo menos uma classe com preço e quantidade? */
export function hasPrices(grades: Grade[]) {
  return grades.some((grade) => grade.price !== undefined && grade.quantity > 0)
}

/** Quantas unidades têm preço (para o preço médio e para avisar de valor parcial). */
export function pricedQuantity(grades: Grade[]) {
  return grades.reduce((sum, grade) => sum + (grade.price !== undefined ? grade.quantity : 0), 0)
}

/** Resumo curto guardado em `grading_results`, por exemplo "Grande 40% · Médio 35%". */
export function summarize(grades: Grade[]) {
  const total = gradesTotal(grades)
  if (!total) return ''
  return grades
    .filter((grade) => grade.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity)
    .map((grade) => `${grade.name} ${Math.round((grade.quantity / total) * 1000) / 10}%`)
    .join(' · ')
    .slice(0, 250)
}
