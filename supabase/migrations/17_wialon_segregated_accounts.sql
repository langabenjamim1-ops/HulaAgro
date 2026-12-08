-- Segregação de contas de rastreamento/sensores por finalidade:
-- 'environment' = GPS/sensores instalados nos galpões (Ambiência)
-- 'fleet'       = GPS instalados nas viaturas (Frota)
-- Seguro para correr mais de uma vez. Corra no SQL Editor do Supabase.

ALTER TABLE public.wialon_accounts
  ADD COLUMN IF NOT EXISTS account_purpose VARCHAR(30) NOT NULL DEFAULT 'environment';

-- Remove a constraint antiga UNIQUE(farm_id), se existir, para permitir uma conta de ambiência e uma de frota por quinta.
DO $$
DECLARE
  c_name text;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.wialon_accounts'::regclass
    AND contype = 'u'
    AND array_length(conkey, 1) = 1;
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.wialon_accounts DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wialon_accounts_farm_purpose
  ON public.wialon_accounts (farm_id, account_purpose);

NOTIFY pgrst, 'reload schema';
