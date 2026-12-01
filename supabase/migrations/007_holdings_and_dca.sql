ALTER TABLE public.user_funds
  ADD COLUMN IF NOT EXISTS units numeric(18,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_cost numeric(18,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS first_buy_date date,
  ADD COLUMN IF NOT EXISTS monthly_dca_thb numeric(14,2);

CREATE TABLE IF NOT EXISTS public.user_dca_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fund_code text NOT NULL REFERENCES public.funds_master(fund_code) ON DELETE CASCADE,
  tx_date date NOT NULL,
  amount_thb numeric(14,2) NOT NULL CHECK (amount_thb > 0),
  nav_price numeric(18,6) NOT NULL CHECK (nav_price > 0),
  units_added numeric(18,6) NOT NULL CHECK (units_added > 0),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_dca_transactions_user_fund_date
  ON public.user_dca_transactions (user_id, fund_code, tx_date DESC);

ALTER TABLE public.user_dca_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_dca_transactions_select_own ON public.user_dca_transactions;
CREATE POLICY user_dca_transactions_select_own ON public.user_dca_transactions
  FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_dca_transactions_insert_own ON public.user_dca_transactions;
CREATE POLICY user_dca_transactions_insert_own ON public.user_dca_transactions
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_dca_transactions_update_own ON public.user_dca_transactions;
CREATE POLICY user_dca_transactions_update_own ON public.user_dca_transactions
  FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_dca_transactions_delete_own ON public.user_dca_transactions;
CREATE POLICY user_dca_transactions_delete_own ON public.user_dca_transactions
  FOR DELETE USING ((select auth.uid()) = user_id);
