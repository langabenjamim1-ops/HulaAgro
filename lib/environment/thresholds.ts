export const DEFAULT_CRITICAL_THRESHOLDS: Record<string, { min: number; max: number }> = {
  temperature: { min: 18, max: 34 },
  humidity: { min: 35, max: 80 },
}

export function resolveSensorThresholds(
  sensorType: string,
  minThreshold?: number | null,
  maxThreshold?: number | null
): { min: number | null; max: number | null } {
  const defaults = DEFAULT_CRITICAL_THRESHOLDS[sensorType]
  return {
    min: minThreshold != null ? Number(minThreshold) : defaults ? defaults.min : null,
    max: maxThreshold != null ? Number(maxThreshold) : defaults ? defaults.max : null,
  }
}

export function evaluateCriticalReading(
  sensorType: string,
  numericValue: number,
  minThreshold?: number | null,
  maxThreshold?: number | null
): { critical: boolean; isBelow: boolean; isAbove: boolean; min: number | null; max: number | null } {
  const { min, max } = resolveSensorThresholds(sensorType, minThreshold, maxThreshold)
  const isBelow = min !== null && numericValue < min
  const isAbove = max !== null && numericValue > max
  return { critical: isBelow || isAbove, isBelow, isAbove, min, max }
}
