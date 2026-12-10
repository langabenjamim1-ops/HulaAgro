-- Adiciona imagem da ave, imagem do ovo e tipo de ovo às genéticas/linhagens.
ALTER TABLE public.genetics
  ADD COLUMN IF NOT EXISTS bird_image_url text,
  ADD COLUMN IF NOT EXISTS egg_image_url text,
  ADD COLUMN IF NOT EXISTS egg_type text;
