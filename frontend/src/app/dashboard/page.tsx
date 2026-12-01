import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { DashboardWorkspace } from "@/components/DashboardWorkspace";
import { computeWatchlistMood } from "@/lib/watchlistMood";
import type {
  DailyBrief,
  FundMaster,
  LineLinkCode,
  NavMetric,
  UserFund,
  WatchlistItem,
} from "@/lib/types";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: userFundsData }, { data: linkCodesData }] =
    await Promise.all([
      supabase
        .from("user_profiles")
        .select("line_user_id, watchlist_limit")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_funds")
        .select("id, user_id, fund_code, alert_nav_drop_pct, is_active, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("line_link_codes")
        .select("code, expires_at, used_at")
        .eq("user_id", user.id)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("expires_at", { ascending: false })
        .limit(1),
    ]);

  const userFunds = (userFundsData ?? []) as UserFund[];
  const fundCodes = userFunds.map((uf) => uf.fund_code);

  const fundsByCode = new Map<string, FundMaster>();
  if (fundCodes.length > 0) {
    const { data: masterRows } = await supabase
      .from("funds_master")
      .select(
        "fund_code, fund_name, sec_proj_id, aimc_category, risk_spectrum, dividend_policy, tax_type, management_fee_pct, top5_holdings"
      )
      .in("fund_code", fundCodes);

    for (const row of (masterRows ?? []) as FundMaster[]) {
      fundsByCode.set(row.fund_code, row);
    }
  }

  const items: WatchlistItem[] = await Promise.all(
    userFunds.map(async (userFund) => {
      const [{ data: navRows }, { data: briefRows }] = await Promise.all([
        supabase
          .from("fund_nav_history")
          .select(
            "fund_code, nav_date, nav_value, buy_price, sell_price, net_asset, daily_pct_change, ma_30, ma_90, z_score, volatility_30d, drawdown_90d_pct, rsi_14, macd_line, macd_signal, macd_histogram, bb_pct_b"
          )
          .eq("fund_code", userFund.fund_code)
          .order("nav_date", { ascending: false })
          .limit(180),
        supabase
          .from("daily_briefs")
          .select("fund_code, brief_date, summary_3_lines, sentiment")
          .eq("fund_code", userFund.fund_code)
          .order("brief_date", { ascending: false })
          .limit(1),
      ]);

      const fund = fundsByCode.get(userFund.fund_code) ?? null;
      const typedNavRows = (navRows ?? []) as NavMetric[];
      const navHistory = [...typedNavRows].reverse().map((r) => ({
        nav_date: r.nav_date,
        nav_value: Number(r.nav_value),
        ma_30:
          r.ma_30 !== null && r.ma_30 !== undefined ? Number(r.ma_30) : null,
        ma_90:
          r.ma_90 !== null && r.ma_90 !== undefined ? Number(r.ma_90) : null,
        rsi_14:
          r.rsi_14 !== null && r.rsi_14 !== undefined ? Number(r.rsi_14) : null,
        macd_line:
          r.macd_line !== null && r.macd_line !== undefined
            ? Number(r.macd_line)
            : null,
        macd_signal:
          r.macd_signal !== null && r.macd_signal !== undefined
            ? Number(r.macd_signal)
            : null,
        macd_histogram:
          r.macd_histogram !== null && r.macd_histogram !== undefined
            ? Number(r.macd_histogram)
            : null,
        bb_pct_b:
          r.bb_pct_b !== null && r.bb_pct_b !== undefined
            ? Number(r.bb_pct_b)
            : null,
      }));
      return {
        userFund,
        fundName: fund?.fund_name ?? userFund.fund_code,
        fund,
        latestNav: typedNavRows[0] ?? null,
        navHistory,
        latestBrief: (briefRows?.[0] as DailyBrief | undefined) ?? null,
      };
    })
  );

  const initialCode = (linkCodesData?.[0] as LineLinkCode | undefined) ?? null;
  const isLinked = Boolean(profile?.line_user_id);
  const latestNavDate = items
    .map((i) => i.latestNav?.nav_date)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);

  const ambientCurves = items
    .map((i) => i.navHistory.map((h) => h.nav_value))
    .filter((c) => c.length >= 2);
  const ambientLabels = items.map((i) => {
    const nav = i.latestNav?.nav_value;
    const z = i.latestNav?.z_score;
    return `${i.userFund.fund_code}  NAV ${nav !== undefined ? Number(nav).toFixed(4) : "—"}  Z ${z !== null && z !== undefined ? Number(z).toFixed(2) : "—"}`;
  });

  const { mood } = computeWatchlistMood(items);

  return (
    <div className="relative flex min-h-screen flex-col">
      <AmbientDataBackdrop curves={ambientCurves} labels={ambientLabels} mood={mood} />
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-[#18181B]">
              <svg
                aria-hidden="true"
                className="h-4 w-4 text-zinc-100"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 17l6-6 4 4 8-8" />
                <path d="M17 7h4v4" />
              </svg>
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-white">
                Thai Funds Advisor
              </h1>
              <p className="text-[11px] tabular-nums text-zinc-400">
                {latestNavDate ? `SEC NAV as of ${latestNavDate}` : "Watchlist Terminal"}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex ${
                isLinked ? "text-emerald-400" : "text-zinc-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLinked ? "bg-emerald-500" : "bg-zinc-600"
                }`}
              />
              LINE {isLinked ? "Connected" : "Not linked"}
            </span>
            <span className="max-w-[180px] truncate text-xs text-zinc-400">
              {user.email}
            </span>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-6 sm:px-6">
        <DashboardWorkspace
          userId={user.id}
          items={items}
          lineUserId={profile?.line_user_id ?? null}
          initialCode={initialCode}
          watchlistLimit={Number(profile?.watchlist_limit ?? 5)}
        />
      </main>

      <AppFooter />
    </div>
  );
}
