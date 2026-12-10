// Catálogo PADRÃO de linhagens comerciais. Não é a lista usada nos formulários:
// serve só para o botão «Importar catálogo padrão» em Configurações → Genéticas,
// que copia estas linhagens para a base de dados da quinta. A partir daí a lista
// é gerida na base de dados (adicionar, editar, desativar).

export type EggType = 'brown' | 'white' | 'cream' | 'tinted' | 'none'

export const EGG_TYPE_META: Record<EggType, { label: string; shellHex: string; borderHex: string; badgeClass: string }> = {
  brown: { label: 'Ovo castanho', shellHex: '#B67346', borderHex: '#8C522B', badgeClass: 'bg-amber-50 text-amber-900 border-amber-200' },
  white: { label: 'Ovo branco', shellHex: '#F9FAF7', borderHex: '#CBD2C6', badgeClass: 'bg-[#F8F9F6] text-[#292F29] border-[#E5E8E2]' },
  cream: { label: 'Ovo creme / rosado', shellHex: '#F2DEC2', borderHex: '#C9AE86', badgeClass: 'bg-orange-50 text-orange-900 border-orange-200' },
  tinted: { label: 'Ovo azul / esverdeado', shellHex: '#CBE0D5', borderHex: '#8FB5A2', badgeClass: 'bg-[#EDF2E8] text-[#34472D] border-[#34472D]/20' },
  none: { label: 'Corte (sem postura comercial)', shellHex: '#E5E8E2', borderHex: '#A8B0A3', badgeClass: 'bg-[#F1F3EE] text-[#737B72] border-[#E5E8E2]' },
}

export interface GeneticGroup {
  label: string
  birdType: 'layers' | 'broilers'
  eggType: EggType
  options: string[]
}

export const GENETIC_GROUPS: GeneticGroup[] = [
  {
    label: 'Postura · ovos castanhos',
    birdType: 'layers',
    eggType: 'brown',
    options: [
      'Lohmann Brown', 'Lohmann Brown Lite', 'Hy-Line Brown', 'ISA Brown', 'Bovans Brown',
      'Dekalb Brown', 'Hisex Brown', 'Novogen Brown', 'Shaver Brown', 'Tetra Brown',
    ],
  },
  {
    label: 'Postura · ovos brancos',
    birdType: 'layers',
    eggType: 'white',
    options: [
      'Lohmann LSL-Lite', 'Hy-Line W-36', 'Hy-Line W-80', 'Hy-Line W-77', 'ISA White',
      'Bovans White', 'Dekalb White', 'Hisex White', 'Novogen White', 'Shaver White',
    ],
  },
  {
    label: 'Corte · crescimento rápido',
    birdType: 'broilers',
    eggType: 'none',
    options: ['Cobb 500', 'Cobb 700', 'Ross 308', 'Ross 708', 'Ross 308 AP', 'Arbor Acres Plus', 'Hubbard Flex', 'Hybro PG+'],
  },
  {
    label: 'Corte · crescimento lento / caipira',
    birdType: 'broilers',
    eggType: 'cream',
    options: ['Sasso', 'Hubbard JA87', 'Kuroiler', 'Boschveld', 'Potchefstroom Koekoek', 'Frango caipira / crioulo'],
  },
]

export function inferEggType(name?: string | null, category?: string | null, birdType?: string | null): EggType {
  const hay = `${name || ''} ${category || ''}`.toLowerCase()
  if (hay.includes('castanh') || hay.includes('brown')) return 'brown'
  if (hay.includes('branc') || hay.includes('white') || hay.includes('lsl')) return 'white'
  if (hay.includes('creme') || hay.includes('caipira') || hay.includes('sasso') || hay.includes('kuroiler')) return 'cream'
  if (hay.includes('azul') || hay.includes('verde') || hay.includes('araucana')) return 'tinted'
  if (birdType === 'broilers') return 'none'
  if (birdType === 'layers') return 'brown'
  return 'cream'
}

export function normalizeEggType(value: unknown, fallbackName?: string | null, category?: string | null, birdType?: string | null): EggType {
  if (value === 'brown' || value === 'white' || value === 'cream' || value === 'tinted' || value === 'none') return value
  return inferEggType(fallbackName, category, birdType)
}

export function defaultCatalog() {
  return GENETIC_GROUPS.flatMap((group) =>
    group.options.map((name) => ({
      genetic_name: name,
      bird_type: group.birdType,
      category: group.label,
      egg_type: group.eggType,
    }))
  )
}