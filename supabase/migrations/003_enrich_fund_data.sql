-- Thai Mutual Fund AI Assistant - Enriched Fund Metadata & Quant Metrics
-- 003_enrich_fund_data.sql

ALTER TABLE public.funds_master
    ADD COLUMN IF NOT EXISTS aimc_category text,
    ADD COLUMN IF NOT EXISTS risk_spectrum smallint CHECK (risk_spectrum BETWEEN 1 AND 8),
    ADD COLUMN IF NOT EXISTS dividend_policy text,
    ADD COLUMN IF NOT EXISTS tax_type text,
    ADD COLUMN IF NOT EXISTS management_fee_pct numeric(6,3),
    ADD COLUMN IF NOT EXISTS top5_holdings jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.fund_nav_history
    ADD COLUMN IF NOT EXISTS buy_price numeric(12,4),
    ADD COLUMN IF NOT EXISTS sell_price numeric(12,4),
    ADD COLUMN IF NOT EXISTS net_asset numeric(18,2),
    ADD COLUMN IF NOT EXISTS volatility_30d numeric(6,3),
    ADD COLUMN IF NOT EXISTS drawdown_90d_pct numeric(6,3);
