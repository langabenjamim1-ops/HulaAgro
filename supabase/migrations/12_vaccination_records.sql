-- Registos e calendário de vacinação por exploração e lote.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.vaccination_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.batches(id) ON DELETE CASCADE,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE SET NULL,
  vaccine_name VARCHAR(255) NOT NULL,
  vaccine_type VARCHAR(100),
  status VARCHAR(30) NOT NULL DEFAULT 'applied', -- 'scheduled', 'applied', 'cancelled'
  scheduled_date DATE,
  application_date DATE,
  application_method VARCHAR(100),
  birds_vaccinated INT DEFAULT 0,
  dosage_volume_ml DECIMAL(8, 2) DEFAULT 0,
  reaction_observed VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vaccination_farm_id ON public.vaccination_records (farm_id);
CREATE INDEX IF NOT EXISTS idx_vaccination_batch_id ON public.vaccination_records (batch_id);
CREATE INDEX IF NOT EXISTS idx_vaccination_date ON public.vaccination_records (application_date DESC, scheduled_date DESC);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.vaccination_records ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer a tabela nova de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
