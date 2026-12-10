// Previsão de postura. Funções puras (sem base de dados), fáceis de testar.
// Nada aqui é inventado: parte dos registos reais do lote e, se existir, da curva de postura da linhagem
// (Configuração → Padrões das linhagens). Sem curva, assume a taxa recente constante e diz-o.

export type StdPoint = { age_days: number; value: number }
export type HistoryDay = { date: string; eggs: number; alive: number }
export type ForecastDay = { date: string; eggs: number; low: number; high: number; rate: number; alive: number }
export type Forecast = {
  ok: boolean
  reason: string | null
  method: 'curva' | 'recente' | null
  base_rate: number | null
  sd: number | null
  sample_days: number
  last_record: string | null
  confidence: 'alta' | 'media' | 'baixa' | null
  curve_ended: boolean
  days: ForecastDay[]
  /** Para somar a faixa de vários lotes: o ruído soma-se em quadratura, a incerteza sistemática soma-se por inteiro. */
  noise: number
  systematic: number
}

const day = (s: string) => String(s).slice(0, 10)
const ms = (s: string) => Date.parse(`${day(s)}T00:00:00Z`)
export const addDays = (s: string, n: number) => new Date(ms(s) + n * 86400000).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86400000)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const MIN_HISTORY_DAYS = 5
export const MAX_STALE_DAYS = 7
/** Multiplicador do desvio para a "faixa provável" (≈ 80% dos casos, se os dias variarem como nos últimos 14). */
export const BAND_Z = 1.28

/** Valor da curva da linhagem numa idade, por interpolação linear. Fora da curva devolve null (não se extrapola). */
export function interpolateStd(points: StdPoint[], age: number): number | null {
  if (points.length === 0) return null
  const sorted = [...points].sort((a, b) => a.age_days - b.age_days)
  if (age < sorted[0].age_days || age > sorted[sorted.length - 1].age_days) return null
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]
    if (p.age_days === age) return p.value
    const n = sorted[i + 1]
    if (n && age > p.age_days && age < n.age_days) return p.value + ((n.value - p.value) * (age - p.age_days)) / (n.age_days - p.age_days)
  }
  return null
}

const failed = (reason: string, sample = 0, last: string | null = null): Forecast => ({
  ok: false, reason, method: null, base_rate: null, sd: null, sample_days: sample, last_record: last, confidence: null, curve_ended: false, days: [], noise: 0, systematic: 0,
})

/** Taxa de referência (últimos 7 dias com registo) e variação diária (desvio padrão dos últimos 14). */
export function recentRate(history: HistoryDay[]) {
  const hist = history.filter((h) => h.alive > 0).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-14)
  if (hist.length === 0) return null
  const last7 = hist.slice(-7)
  const eggs7 = last7.reduce((s, h) => s + h.eggs, 0)
  const alive7 = last7.reduce((s, h) => s + h.alive, 0)
  const rates = hist.map((h) => (h.eggs / h.alive) * 100)
  const mean = rates.reduce((s, v) => s + v, 0) / rates.length
  const sd = rates.length > 1 ? Math.sqrt(rates.reduce((s, v) => s + (v - mean) ** 2, 0) / (rates.length - 1)) : 0
  return { hist, base: (eggs7 / alive7) * 100, sd, last: hist[hist.length - 1].date }
}

/** Idade de referência da taxa recente: a média de 7 dias está centrada 3 dias antes do último registo. */
const refAgeOf = (hatch: string | null, lastDate: string) => (hatch ? Math.max(0, daysBetween(hatch, lastDate) - 3) : null)

export function forecastBatch(input: {
  today: string; alive: number; hatchDate: string | null; history: HistoryDay[]; mortalityPerDay: number; standards: StdPoint[]; horizon: number
}): Forecast {
  const { today, alive, hatchDate, history, mortalityPerDay, standards, horizon } = input
  if (alive <= 0) return failed('Sem aves vivas neste lote.')
  const recent = recentRate(history)
  if (!recent || recent.hist.length < MIN_HISTORY_DAYS) return failed(`Só há ${recent?.hist.length ?? 0} dia(s) com postura registada; são precisos pelo menos ${MIN_HISTORY_DAYS}.`, recent?.hist.length ?? 0, recent?.last ?? null)
  const stale = daysBetween(recent.last, today)
  if (stale > MAX_STALE_DAYS) return failed(`O último registo de postura é de há ${stale} dias. Atualize os registos para prever.`, recent.hist.length, recent.last)

  const refAge = refAgeOf(hatchDate, recent.last)
  const stdRef = refAge === null ? null : interpolateStd(standards, refAge)
  const useCurve = stdRef !== null && stdRef > 0
  let lastStd = stdRef
  let curveEnded = false

  const days: ForecastDay[] = []
  for (let k = 1; k <= horizon; k++) {
    const date = addDays(today, k)
    let rate = recent.base
    if (useCurve && hatchDate && stdRef) {
      const std = interpolateStd(standards, daysBetween(hatchDate, date))
      if (std === null) curveEnded = true
      else lastStd = std
      rate = clamp(recent.base * ((lastStd ?? stdRef) / stdRef), 0, 100)
    }
    const aliveK = Math.max(0, alive - mortalityPerDay * k)
    days.push({
      date, rate: Math.round(rate * 10) / 10, alive: Math.round(aliveK),
      eggs: Math.round((aliveK * rate) / 100),
      low: Math.round(Math.max(0, (aliveK * (rate - recent.sd)) / 100)),
      high: Math.round((aliveK * Math.min(100, rate + recent.sd)) / 100),
    })
  }

  const systematic = useCurve ? 2 : 3
  const confidence: Forecast['confidence'] = useCurve && recent.hist.length >= 10 && recent.sd <= 3 ? 'alta' : recent.hist.length >= 7 && recent.sd <= 6 ? 'media' : 'baixa'
  return {
    ok: true, reason: null, method: useCurve ? 'curva' : 'recente', base_rate: Math.round(recent.base * 10) / 10, sd: Math.round(recent.sd * 10) / 10,
    sample_days: recent.hist.length, last_record: recent.last, confidence, curve_ended: curveEnded, days,
    noise: Math.sqrt(days.reduce((s, d) => s + ((recent.sd / 100) * d.alive) ** 2, 0)),
    systematic: (systematic / 100) * days.reduce((s, d) => s + d.alive, 0),
  }
}

/** Faixa provável do total de ovos de um ou mais lotes. */
export function totalBand(eggs: number, noise: number, systematic: number) {
  const half = BAND_Z * noise + systematic
  return { total: Math.round(eggs), low: Math.round(Math.max(0, eggs - half)), high: Math.round(eggs + half) }
}

export type BreakEvenWhen =
  | { status: 'abaixo_ja'; days: 0 }
  | { status: 'previsto'; days: number; date: string }
  | { status: 'nao_previsto'; days: null }
  | { status: 'sem_curva'; days: null }

/** Em quantos dias a taxa de postura deve cair abaixo do ponto de equilíbrio, seguindo a curva da linhagem. */
export function daysToBreakEven(input: {
  today: string; hatchDate: string | null; history: HistoryDay[]; standards: StdPoint[]; breakEvenRate: number | null; maxDays?: number
}): BreakEvenWhen | null {
  const { today, hatchDate, history, standards, breakEvenRate, maxDays = 365 } = input
  const recent = recentRate(history)
  if (!recent || breakEvenRate === null || recent.hist.length < MIN_HISTORY_DAYS) return null
  if (recent.base < breakEvenRate) return { status: 'abaixo_ja', days: 0 }
  const refAge = refAgeOf(hatchDate, recent.last)
  const stdRef = refAge === null ? null : interpolateStd(standards, refAge)
  if (!hatchDate || !stdRef || stdRef <= 0) return { status: 'sem_curva', days: null }
  for (let k = 1; k <= maxDays; k++) {
    const std = interpolateStd(standards, daysBetween(hatchDate, addDays(today, k)))
    if (std === null) return { status: 'nao_previsto', days: null }
    if (recent.base * (std / stdRef) < breakEvenRate) return { status: 'previsto', days: k, date: addDays(today, k) }
  }
  return { status: 'nao_previsto', days: null }
}