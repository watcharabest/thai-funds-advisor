-- Thai Mutual Fund AI Assistant - Technical Indicators
-- 004_technical_indicators.sql

ALTER TABLE public.fund_nav_history
    ADD COLUMN IF NOT EXISTS rsi_14 numeric(6,2),
    ADD COLUMN IF NOT EXISTS macd_line numeric(10,4),
    ADD COLUMN IF NOT EXISTS macd_signal numeric(10,4),
    ADD COLUMN IF NOT EXISTS macd_histogram numeric(10,4),
    ADD COLUMN IF NOT EXISTS bb_pct_b numeric(6,2);
