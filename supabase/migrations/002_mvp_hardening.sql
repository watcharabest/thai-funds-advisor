-- Thai Mutual Fund AI Assistant - MVP Hardening Migration
-- 002_mvp_hardening.sql

-- 1. Add amc_id to funds_master for incremental SEC Open Data API syncs
ALTER TABLE public.funds_master
    ADD COLUMN IF NOT EXISTS amc_id text;

-- 2. Add missing foreign key indexes
CREATE INDEX IF NOT EXISTS idx_user_funds_fund_code
    ON public.user_funds (fund_code);

CREATE INDEX IF NOT EXISTS idx_line_link_codes_user_id
    ON public.line_link_codes (user_id);

-- 3. Harden enforce_max_5_funds() with explicit search_path
CREATE OR REPLACE FUNCTION public.enforce_max_5_funds()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    fund_count integer;
BEGIN
    SELECT COUNT(*) INTO fund_count
    FROM public.user_funds
    WHERE user_id = NEW.user_id;

    IF fund_count >= 5 THEN
        RAISE EXCEPTION 'Maximum of 5 funds per user reached'
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

-- 4. Drop unsafe user_profiles UPDATE policy (line_user_id is written only via backend service_role)
DROP POLICY IF EXISTS "user_profiles_update_own" ON public.user_profiles;

-- 5. Optimize auth.uid() evaluation in user-scoped RLS policies using (select auth.uid())

-- user_profiles
DROP POLICY IF EXISTS "user_profiles_select_own" ON public.user_profiles;
CREATE POLICY "user_profiles_select_own" ON public.user_profiles
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = id);

-- user_funds
DROP POLICY IF EXISTS "user_funds_select_own" ON public.user_funds;
CREATE POLICY "user_funds_select_own" ON public.user_funds
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_funds_insert_own" ON public.user_funds;
CREATE POLICY "user_funds_insert_own" ON public.user_funds
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_funds_update_own" ON public.user_funds;
CREATE POLICY "user_funds_update_own" ON public.user_funds
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_funds_delete_own" ON public.user_funds;
CREATE POLICY "user_funds_delete_own" ON public.user_funds
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- line_link_codes
DROP POLICY IF EXISTS "line_link_codes_select_own" ON public.line_link_codes;
CREATE POLICY "line_link_codes_select_own" ON public.line_link_codes
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "line_link_codes_insert_own" ON public.line_link_codes;
CREATE POLICY "line_link_codes_insert_own" ON public.line_link_codes
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "line_link_codes_delete_own" ON public.line_link_codes;
CREATE POLICY "line_link_codes_delete_own" ON public.line_link_codes
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- notification_logs
DROP POLICY IF EXISTS "notification_logs_select_own" ON public.notification_logs;
CREATE POLICY "notification_logs_select_own" ON public.notification_logs
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);
