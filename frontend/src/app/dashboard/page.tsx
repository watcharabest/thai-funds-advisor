import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { DashboardWorkspace } from "@/components/DashboardWorkspace";
import { computeWatchlistMood } from "@/lib/watchlistMood";
import type {
  DailyBrief,
  DcaTransaction,
  FundMaster,
  LineLinkCode,
  NavMetric,
  UserFund,
  WatchlistItem,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    { data: profile },
    { data: userFundsData },
    { data: linkCodesData },
    { data: dcaData },
  ] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("line_user_id, watchlist_limit")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("user_funds")
      .select(
        "id, user_id, fund_code, alert_nav_drop_pct, is_active, created_at, units, avg_cost, first_buy_date, monthly_dca_thb"
      )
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
    supabase
      .from("user_dca_transactions")
      .select(
        "id, user_id, fund_code, tx_date, amount_thb, nav_price, units_added, note, created_at"
      )
      .eq("user_id", user.id)
      .order("tx_date", { ascending: false }),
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

  const dcaByCode = new Map<string, DcaTransaction[]>();
  for (const tx of (dcaData ?? []) as DcaTransaction[]) {
    const arr = dcaByCode.get(tx.fund_code) ?? [];
    arr.push(tx);
    dcaByCode.set(tx.fund_code, arr);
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
        dcaTransactions: dcaByCode.get(userFund.fund_code) ?? [],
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
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <AmbientDataBackdrop curves={ambientCurves} labels={ambientLabels} mood={mood} />
      <AppHeader
        activeTab="dashboard"
        latestNavDate={latestNavDate}
        isLinked={isLinked}
        userEmail={user.email}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:pb-8">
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
