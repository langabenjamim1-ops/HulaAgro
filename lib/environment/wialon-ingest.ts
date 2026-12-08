import { getAdmin } from '@/lib/batches/server'

export interface MappedFacilitySensor {
  id: string
  farm_id: string
  facility_id: string
  facility_name?: string | null
  wialon_unit_id: number
  wialon_sensor_id: number
  sensor_name: string
  sensor_type: string
  unit_label?: string | null
  min_threshold?: number | null
  max_threshold?: number | null
  is_active: boolean
}

export async function recordWialonSensorReading(
  admin: ReturnType<typeof getAdmin>,
  mapping: MappedFacilitySensor,
  numericValue: number,
  recordedAt: Date,
  source: 'wialon_webhook' | 'wialon_sync'
): Promise<{ recorded: boolean; alertCreated: boolean }> {
  const recordDate = recordedAt.toISOString().slice(0, 10)
  const recordTime = recordedAt.toISOString().slice(11, 19)

  // Evita duplicados se a mesma leitura já foi gravada nos últimos 5 minutos
  const fiveMinAgo = new Date(recordedAt.getTime() - 5 * 60 * 1000).toISOString()
  const { data: recent } = await admin
    .from('environmental_monitoring')
    .select('id, temperature, humidity, energy_consumption, created_at')
    .eq('farm_id', mapping.farm_id)
    .eq('wialon_unit_id', mapping.wialon_unit_id)
    .eq('wialon_sensor_id', mapping.wialon_sensor_id)
    .gte('created_at', fiveMinAgo)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (recent) {
    const prevVal =
      mapping.sensor_type === 'temperature'
        ? recent.temperature
        : mapping.sensor_type === 'humidity'
          ? recent.humidity
          : mapping.sensor_type === 'energy'
            ? recent.energy_consumption
            : null
    if (source === 'wialon_sync' || (prevVal !== null && Number(prevVal) === numericValue)) {
      return { recorded: false, alertCreated: false }
    }
  }

  // Associa automaticamente ao lote ativo no galpão, se existir
  const { data: activeBatch } = await admin
    .from('batches')
    .select('id')
    .eq('farm_id', mapping.farm_id)
    .eq('facility_id', mapping.facility_id)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const payload: Record<string, unknown> = {
    farm_id: mapping.farm_id,
    facility_id: mapping.facility_id,
    batch_id: activeBatch?.id ?? null,
    record_date: recordDate,
    record_time: recordTime,
    source,
    wialon_unit_id: mapping.wialon_unit_id,
    wialon_sensor_id: mapping.wialon_sensor_id,
    notes: `Receção automática Wialon (${mapping.facility_name || 'Galpão'} • ${mapping.sensor_name})`,
  }

  if (mapping.sensor_type === 'temperature') payload.temperature = numericValue
  else if (mapping.sensor_type === 'humidity') payload.humidity = numericValue
  else if (mapping.sensor_type === 'energy') payload.energy_consumption = numericValue
  else if (mapping.sensor_type === 'ventilation') payload.ventilation_status = `${numericValue} ${mapping.unit_label || ''}`.trim()
  else payload.air_quality = `${mapping.sensor_name}: ${numericValue} ${mapping.unit_label || ''}`.trim()

  const { error: insertErr } = await admin.from('environmental_monitoring').insert([payload])
  if (insertErr) {
    throw new Error(insertErr.message)
  }

  let alertCreated = false
  const minT = mapping.min_threshold != null ? Number(mapping.min_threshold) : null
  const maxT = mapping.max_threshold != null ? Number(mapping.max_threshold) : null
  const isBelow = minT !== null && numericValue < minT
  const isAbove = maxT !== null && numericValue > maxT

  if (isBelow || isAbove) {
    const unit = mapping.unit_label || (mapping.sensor_type === 'temperature' ? '°C' : mapping.sensor_type === 'humidity' ? '%' : '')
    const alertTitle = `${mapping.sensor_name} fora do limite (${mapping.facility_name || 'Galpão'})`
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()

    const { data: existingAlert } = await admin
      .from('alerts')
      .select('id')
      .eq('farm_id', mapping.farm_id)
      .eq('alert_title', alertTitle)
      .eq('status', 'active')
      .gte('created_at', oneHourAgo)
      .limit(1)
      .maybeSingle()

    if (!existingAlert) {
      const boundText = isBelow ? `abaixo do mínimo (${minT}${unit})` : `acima do máximo (${maxT}${unit})`
      await admin.from('alerts').insert([{
        farm_id: mapping.farm_id,
        alert_type: 'critical',
        alert_title: alertTitle,
        alert_message: `Leitura automática Wialon: ${numericValue}${unit} — ${boundText}. Unidade ${mapping.wialon_unit_id}, Sensor ${mapping.wialon_sensor_id}.`,
        status: 'active',
      }])
      alertCreated = true
    }
  }

  return { recorded: true, alertCreated }
}
