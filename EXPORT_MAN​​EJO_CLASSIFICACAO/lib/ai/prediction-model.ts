export type PredictionObservation = { date: string; value: number }
export type PredictionPoint = { date: string; expected: number; low: number; high: number }
export type PredictionResult = {
  ready: boolean
  reason: string | null
  points: PredictionPoint[]
  sampleDays: number
  lastDate: string | null
  staleDays: number | null
  confidence: 'alta' | 'média' | 'baixa' | null
  trend: 'subida' | 'estável' | 'descida' | null
  slopePerDay: number | null
}

const DAY_MS = 86400000
const MIN_SAMPLE_DAYS = 5
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const roundTo = (value: number, precision: number) => {
  const factor = 10 ** precision
  return Math.round(value * factor) / factor
}
const parseDay = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : null
}

export function forecastTimeSeries(
  observations: PredictionObservation[],
  options: { asOfDate: string; horizon: number; precision?: number; maxValue?: number },
): PredictionResult {
  const { asOfDate, horizon, precision = 1, maxValue = Number.POSITIVE_INFINITY } = options
  const today = parseDay(asOfDate)
  const safeHorizon = Number.isInteger(horizon) ? clamp(horizon, 1, 30) : 7
  const history = observations
    .filter((point) => point && typeof point.date === 'string' && Number.isFinite(point.value) && point.value >= 0 && parseDay(point.date) !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-21)
  const last = history[history.length - 1]

  if (history.length < MIN_SAMPLE_DAYS) {
    return {
      ready: false,
      reason: `São necessários pelo menos ${MIN_SAMPLE_DAYS} dias com registos válidos; existem ${history.length}.`,
      points: [],
      sampleDays: history.length,
      lastDate: last?.date ?? null,
      staleDays: today !== null && last ? Math.max(0, Math.floor((today - (parseDay(last.date) as number)) / DAY_MS)) : null,
      confidence: null,
      trend: null,
      slopePerDay: null,
    }
  }

  const firstTimestamp = parseDay(history[0].date) as number
  const points = history.map((point, index) => ({
    x: Math.round(((parseDay(point.date) as number) - firstTimestamp) / DAY_MS),
    y: point.value,
    weight: 1 + index / Math.max(1, history.length - 1),
  }))
  const totalWeight = points.reduce((sum, point) => sum + point.weight, 0)
  const meanX = points.reduce((sum, point) => sum + point.x * point.weight, 0) / totalWeight
  const meanY = points.reduce((sum, point) => sum + point.y * point.weight, 0) / totalWeight
  const varianceX = points.reduce((sum, point) => sum + point.weight * (point.x - meanX) ** 2, 0)
  const slope = varianceX > 0
    ? points.reduce((sum, point) => sum + point.weight * (point.x - meanX) * (point.y - meanY), 0) / varianceX
    : 0
  const intercept = meanY - slope * meanX
  const error = Math.sqrt(points.reduce((sum, point) => sum + point.weight * (point.y - (intercept + slope * point.x)) ** 2, 0) / totalWeight)
  const lastTimestamp = parseDay(last.date) as number
  const lastX = points[points.length - 1].x
  const anchoredValue = (last.value + intercept + slope * lastX) / 2
  const slopePerDay = slope * 0.65
  const baseline = history.slice(-7).reduce((sum, point) => sum + point.value, 0) / Math.min(7, history.length)
  const staleDays = today === null ? null : Math.max(0, Math.floor((today - lastTimestamp) / DAY_MS))
  const forecastStart = today !== null && today > lastTimestamp ? today : lastTimestamp
  const elapsedDays = Math.floor((forecastStart - lastTimestamp) / DAY_MS)
  const relativeError = error / Math.max(Math.abs(baseline), 1)

  let confidence: PredictionResult['confidence'] =
    history.length >= 14 && staleDays !== null && staleDays <= 2 ? 'alta'
      : history.length >= 7 && staleDays !== null && staleDays <= 7 ? 'média'
        : 'baixa'
  if (relativeError > 0.75) confidence = confidence === 'alta' ? 'média' : 'baixa'
  else if (relativeError > 0.4 && confidence === 'alta') confidence = 'média'

  const forecastPoints: PredictionPoint[] = []
  for (let offset = 1; offset <= safeHorizon; offset++) {
    const date = new Date(forecastStart + offset * DAY_MS).toISOString().slice(0, 10)
    const daysFromLast = elapsedDays + offset
    const expected = clamp(anchoredValue + slopePerDay * daysFromLast, 0, maxValue)
    const distance = lastX + daysFromLast - meanX
    const regressionUncertainty = varianceX > 0 ? (distance ** 2 / varianceX) : 0
    const minimumMargin = Math.abs(expected) * 0.03
    const margin = 1.28 * Math.max(error, minimumMargin) * Math.sqrt(1 + 1 / history.length + regressionUncertainty)
    forecastPoints.push({
      date,
      expected: roundTo(expected, precision),
      low: roundTo(clamp(expected - margin, 0, maxValue), precision),
      high: roundTo(clamp(expected + margin, 0, maxValue), precision),
    })
  }

  const endValue = forecastPoints[forecastPoints.length - 1]?.expected ?? anchoredValue
  const change = endValue - last.value
  const trendThreshold = Math.max(Math.abs(last.value) * 0.03, 0.1)

  return {
    ready: true,
    reason: null,
    points: forecastPoints,
    sampleDays: history.length,
    lastDate: last.date,
    staleDays,
    confidence,
    trend: change > trendThreshold ? 'subida' : change < -trendThreshold ? 'descida' : 'estável',
    slopePerDay: roundTo(slopePerDay, precision),
  }
}
