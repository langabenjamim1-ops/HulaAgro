-- Classificação de bandos: ovos (por calibre/qualidade) e aves (por categoria), por lote.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.flock_classifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  classification_date DATE NOT NULL DEFAULT CURRENT_DATE,
  classification_type VARCHAR(100) NOT NULL,
  total_birds INT,
  classification_details JSONB,
  grading_results VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flock_class_batch_id ON public.flock_classifications (batch_id);
CREATE INDEX IF NOT EXISTS idx_flock_classifications_date ON public.flock_classifications (classification_date DESC);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.flock_classifications ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer a tabela nova de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
