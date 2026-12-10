-- Adiciona campos detalhados de classificação, finalidade, morfologia e adaptação às genéticas/linhagens.
ALTER TABLE public.genetics
  ADD COLUMN IF NOT EXISTS classification text,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS plumage text,
  ADD COLUMN IF NOT EXISTS comb text,
  ADD COLUMN IF NOT EXISTS legs text,
  ADD COLUMN IF NOT EXISTS beak text,
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS stature text,
  ADD COLUMN IF NOT EXISTS adaptation text;
