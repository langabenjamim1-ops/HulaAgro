-- Tabelas complementares de Recursos Humanos: Avaliações de desempenho e Banco de horas.
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

CREATE TABLE IF NOT EXISTS public.employee_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employee_records(id) ON DELETE CASCADE,
  evaluation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  period_label VARCHAR(100),
  score DECIMAL(4, 2) NOT NULL DEFAULT 0, -- 0 a 10
  evaluator_name VARCHAR(150),
  strengths TEXT,
  improvements TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'completed', -- 'draft', 'completed', 'acknowledged'
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.time_bank_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employee_records(id) ON DELETE CASCADE,
  record_date DATE NOT NULL DEFAULT CURRENT_DATE,
  entry_type VARCHAR(30) NOT NULL DEFAULT 'credit', -- 'credit' (horas extras), 'debit' (compensação/folga)
  hours DECIMAL(6, 2) NOT NULL DEFAULT 0,
  reason VARCHAR(255),
  status VARCHAR(30) NOT NULL DEFAULT 'approved', -- 'pending', 'approved', 'rejected'
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emp_eval_farm_id ON public.employee_evaluations (farm_id);
CREATE INDEX IF NOT EXISTS idx_emp_eval_employee_id ON public.employee_evaluations (employee_id);
CREATE INDEX IF NOT EXISTS idx_time_bank_farm_id ON public.time_bank_records (farm_id);
CREATE INDEX IF NOT EXISTS idx_time_bank_employee_id ON public.time_bank_records (employee_id);

-- Só o servidor (chave de serviço) acede; sem políticas, a chave anónima fica bloqueada.
ALTER TABLE public.employee_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_bank_records ENABLE ROW LEVEL SECURITY;

-- Faz o PostgREST reconhecer as tabelas novas de imediato (resolve "schema cache").
NOTIFY pgrst, 'reload schema';
