-- Thai Mutual Fund AI Assistant - Canonical MVP Schema
-- 001_init.sql

-- 1. User Profiles (linked to auth.users)
CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    line_user_id text UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-create user_profiles row on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.user_profiles (id)
    VALUES (NEW.id)
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 2. Funds Master
CREATE TABLE public.funds_master (
    fund_code text PRIMARY KEY,
    sec_proj_id text UNIQUE,
    fund_name text NOT NULL,
    core_asset_keywords text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. User Funds Watchlist (max 5 funds per user)
CREATE TABLE public.user_funds (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    fund_code text NOT NULL REFERENCES public.funds_master(fund_code) ON DELETE CASCADE,
    alert_nav_drop_pct numeric(5,2) CHECK (alert_nav_drop_pct > 0),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, fund_code)
);

CREATE OR REPLACE FUNCTION public.enforce_max_5_funds()
RETURNS trigger
LANGUAGE plpgsql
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

CREATE TRIGGER trg_enforce_max_5_funds
    BEFORE INSERT ON public.user_funds
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_max_5_funds();

-- 4. LINE Link Codes (temporary 6-char alphanumeric: LINK-XXXXXX)
CREATE TABLE public.line_link_codes (
    code varchar(11) PRIMARY KEY CHECK (code ~ '^LINK-[A-Z0-9]{6}$'),
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    line_user_id text,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
    used_at timestamptz
);

-- 5. Fund NAV History & Quantitative Metrics
CREATE TABLE public.fund_nav_history (
    fund_code text NOT NULL REFERENCES public.funds_master(fund_code) ON DELETE CASCADE,
    nav_date date NOT NULL,
    nav_value numeric(12,4) NOT NULL,
    daily_pct_change numeric(6,3),
    ma_30 numeric(12,4),
    ma_90 numeric(12,4),
    z_score numeric(6,3),
    PRIMARY KEY (fund_code, nav_date)
);

-- 6. Daily AI Briefs
CREATE TABLE public.daily_briefs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    fund_code text NOT NULL REFERENCES public.funds_master(fund_code) ON DELETE CASCADE,
    brief_date date NOT NULL,
    summary_3_lines text NOT NULL,
    sentiment text NOT NULL CHECK (sentiment IN ('Positive', 'Negative', 'Neutral')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (fund_code, brief_date)
);

-- 7. Notification Logs (idempotent per user/fund/type/day)
CREATE TABLE public.notification_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    fund_code text NOT NULL REFERENCES public.funds_master(fund_code) ON DELETE CASCADE,
    notif_type text NOT NULL CHECK (notif_type IN ('DAILY_BRIEF', 'ALERT_DROP')),
    sent_date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, fund_code, notif_type, sent_date)
);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funds_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_funds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_link_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_nav_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- user_profiles: users can read/update their own profile
CREATE POLICY "user_profiles_select_own" ON public.user_profiles
    FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "user_profiles_update_own" ON public.user_profiles
    FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- funds_master: authenticated users can read
CREATE POLICY "funds_master_select_authenticated" ON public.funds_master
    FOR SELECT TO authenticated USING (true);

-- user_funds: users manage their own watchlist
CREATE POLICY "user_funds_select_own" ON public.user_funds
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "user_funds_insert_own" ON public.user_funds
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_funds_update_own" ON public.user_funds
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_funds_delete_own" ON public.user_funds
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- line_link_codes: users can read/create/delete their own link codes
CREATE POLICY "line_link_codes_select_own" ON public.line_link_codes
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "line_link_codes_insert_own" ON public.line_link_codes
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "line_link_codes_delete_own" ON public.line_link_codes
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- fund_nav_history & daily_briefs: authenticated users can read
CREATE POLICY "fund_nav_history_select_authenticated" ON public.fund_nav_history
    FOR SELECT TO authenticated USING (true);
CREATE POLICY "daily_briefs_select_authenticated" ON public.daily_briefs
    FOR SELECT TO authenticated USING (true);

-- notification_logs: users can read their own logs
CREATE POLICY "notification_logs_select_own" ON public.notification_logs
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
