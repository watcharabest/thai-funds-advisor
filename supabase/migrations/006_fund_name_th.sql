ALTER TABLE public.funds_master
  ADD COLUMN IF NOT EXISTS fund_name_th text;
