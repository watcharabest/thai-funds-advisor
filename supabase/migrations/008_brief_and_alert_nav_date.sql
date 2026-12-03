-- Track the underlying NAV date each daily brief and notification log corresponds to,
-- so stale-check suppression compares nav_date vs previous nav_date (allowing backfilled NAVs).
-- 008_brief_and_alert_nav_date.sql

ALTER TABLE public.daily_briefs
    ADD COLUMN IF NOT EXISTS nav_date date;

ALTER TABLE public.notification_logs
    ADD COLUMN IF NOT EXISTS nav_date date;

-- Backfill existing daily_briefs rows with the latest NAV date on or before brief_date
UPDATE public.daily_briefs db
SET nav_date = (
    SELECT MAX(fnh.nav_date)
    FROM public.fund_nav_history fnh
    WHERE fnh.fund_code = db.fund_code
      AND fnh.nav_date <= db.brief_date
)
WHERE db.nav_date IS NULL;

-- Backfill existing notification_logs rows with the latest NAV date on or before sent_date
UPDATE public.notification_logs nl
SET nav_date = (
    SELECT MAX(fnh.nav_date)
    FROM public.fund_nav_history fnh
    WHERE fnh.fund_code = nl.fund_code
      AND fnh.nav_date <= nl.sent_date
)
WHERE nl.nav_date IS NULL;
