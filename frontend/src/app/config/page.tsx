import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { ConfigWorkspace } from "@/components/ConfigWorkspace";
import type {
  DcaTransaction,
  FundMaster,
  LineLinkCode,
  NavMetric,
  UserFund,
  WatchlistItem,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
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
      .select("line_user_id")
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
      .select("fund_code, fund_name, fund_name_th, sec_proj_id")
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
      const { data: navRows } = await supabase
        .from("fund_nav_history")
        .select("fund_code, nav_date, nav_value, daily_pct_change")
        .eq("fund_code", userFund.fund_code)
        .order("nav_date", { ascending: false })
        .limit(1);

      const fund = fundsByCode.get(userFund.fund_code) ?? null;
      const latestNav = ((navRows ?? []) as NavMetric[])[0] ?? null;

      return {
        userFund,
        fundName: fund?.fund_name ?? userFund.fund_code,
        fund,
        latestNav,
        navHistory: [],
        latestBrief: null,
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

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <AmbientDataBackdrop />
      <AppHeader
        activeTab="config"
        latestNavDate={latestNavDate}
        isLinked={isLinked}
        userEmail={user.email}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:pb-8">
        <ConfigWorkspace
          userId={user.id}
          initialItems={items}
          lineUserId={profile?.line_user_id ?? null}
          initialCode={initialCode}
        />
      </main>

      <AppFooter />
    </div>
  );
}
