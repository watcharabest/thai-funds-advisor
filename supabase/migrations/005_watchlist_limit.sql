ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS watchlist_limit integer NOT NULL DEFAULT 5
    CHECK (watchlist_limit > 0 AND watchlist_limit <= 50);

CREATE OR REPLACE FUNCTION public.enforce_max_5_funds()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
    fund_count integer;
    max_funds integer;
BEGIN
    SELECT COUNT(*) INTO fund_count
    FROM public.user_funds
    WHERE user_id = NEW.user_id;

    SELECT COALESCE(watchlist_limit, 5) INTO max_funds
    FROM public.user_profiles
    WHERE id = NEW.user_id;

    IF max_funds IS NULL THEN
        max_funds := 5;
    END IF;

    IF fund_count >= max_funds THEN
        RAISE EXCEPTION 'Maximum of % funds per user reached', max_funds
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;
