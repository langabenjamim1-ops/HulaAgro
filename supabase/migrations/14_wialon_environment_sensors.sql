-- Contas Wialon por exploração e associação de sensores Wialon aos galpões.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.wialon_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL UNIQUE REFERENCES public.farms(id) ON DELETE CASCADE,
  account_label VARCHAR(150),
  api_host VARCHAR(255) NOT NULL DEFAULT 'https://hst-api.wialon.com',
  wialon_token TEXT NOT NULL,
  ingest_secret TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.facility_sensors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  wialon_unit_id BIGINT NOT NULL,
  wialon_unit_name VARCHAR(255),
  wialon_sensor_id BIGINT NOT NULL,
  sensor_name VARCHAR(255) NOT NULL,
  sensor_type VARCHAR(50) NOT NULL DEFAULT 'temperature', -- 'temperature', 'humidity', 'ventilation', 'energy', 'co2', 'ammonia', 'other'
  parameter_name VARCHAR(120),
  unit_label VARCHAR(30),
  min_threshold DECIMAL(10, 2),
  max_threshold DECIMAL(10, 2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (farm_id, wialon_unit_id, wialon_sensor_id)
);

ALTER TABLE public.wialon_accounts
  ADD COLUMN IF NOT EXISTS ingest_secret TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

CREATE INDEX IF NOT EXISTS idx_wialon_accounts_farm_id ON public.wialon_accounts (farm_id);
CREATE INDEX IF NOT EXISTS idx_wialon_accounts_ingest_secret ON public.wialon_accounts (ingest_secret);
CREATE INDEX IF NOT EXISTS idx_facility_sensors_farm_id ON public.facility_sensors (farm_id);
CREATE INDEX IF NOT EXISTS idx_facility_sensors_facility_id ON public.facility_sensors (facility_id);

-- Colunas para identificar leituras recebidas automaticamente do Wialon por galpão
ALTER TABLE public.environmental_monitoring
  ADD COLUMN IF NOT EXISTS facility_id UUID REFERENCES public.facilities(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source VARCHAR(30) DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS wialon_unit_id BIGINT,
  ADD COLUMN IF NOT EXISTS wialon_sensor_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_env_monitoring_facility_date
  ON public.environmental_monitoring (facility_id, record_date DESC, record_time DESC);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.wialon_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_sensors ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer as tabelas novas de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
