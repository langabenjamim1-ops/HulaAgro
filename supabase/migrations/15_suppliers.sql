-- Catálogo de fornecedores por exploração.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  supplier_name VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  phone VARCHAR(50),
  email VARCHAR(150),
  location VARCHAR(255),
  nuit VARCHAR(50),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (farm_id, supplier_name)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_farm_id ON public.suppliers (farm_id);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer a tabela nova de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
