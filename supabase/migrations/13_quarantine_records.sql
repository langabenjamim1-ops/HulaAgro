-- Registos de quarentena, isolamento sanitário e liberação por exploração e lote.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.quarantine_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.batches(id) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  expected_end_date DATE,
  release_date DATE,
  reason VARCHAR(255) NOT NULL,
  birds_quarantined INT NOT NULL DEFAULT 0,
  area_location VARCHAR(255) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active', -- 'active', 'extended', 'released', 'cancelled'
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quarantine_farm_id ON public.quarantine_records (farm_id);
CREATE INDEX IF NOT EXISTS idx_quarantine_batch_id ON public.quarantine_records (batch_id);
CREATE INDEX IF NOT EXISTS idx_quarantine_status_date ON public.quarantine_records (status, start_date DESC);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.quarantine_records ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer a tabela nova de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
