export type WialonSensorKind =
  | 'fuel_level'
  | 'fuel_absolute'
  | 'fuel_instant'
  | 'fuel_impulse'
  | 'mileage'
  | 'engine_operation'
  | 'engine_hours'
  | 'driver'
  | 'temperature'
  | 'other'

/** Classifica um sensor pelo tipo configurado na Wialon (campo `t`). */
export function classifySensor(type: string): WialonSensorKind {
  switch (type.trim().toLowerCase()) {
    case 'fuel level': return 'fuel_level'
    case 'absolute fuel consumption': return 'fuel_absolute'
    case 'instant fuel consumption': return 'fuel_instant'
    case 'impulse fuel consumption': return 'fuel_impulse'
    case 'mileage': return 'mileage'
    case 'engine operation': return 'engine_operation'
    case 'engine hours': return 'engine_hours'
    case 'driver': return 'driver'
    case 'temperature': return 'temperature'
    default: return 'other'
  }
}

export type WialonSensor = {
  id: number
  name: string
  type: string
  kind?: WialonSensorKind
  unit: string
  parameter: string
  value: number | string | null
  formattedValue: string | null
}

export type WialonUnit = {
  id: number
  name: string
  position: {
    latitude: number
    longitude: number
    altitude: number
    speed: number
    course: number
    satellites: number
    timestamp: number
  } | null
  connected: boolean
  lastMessageTimestamp: number
  /** Última mensagem recebida do dispositivo (segundos UNIX), 0 se desconhecida. */
  lastCommunication?: number
  /** Identificador da conta Wialon a que a unidade pertence (campo `bact`). */
  accountId?: number | null
  mileage: string | null
  engineHours: string | null
  sensors: WialonSensor[]
}