"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NavSparkline, type ChartTimeframe } from "@/components/NavSparkline";
import { RiskSpectrumBar, ZScoreGauge } from "@/components/QuantGauges";
import type { WatchlistFilter } from "@/components/DashboardWorkspace";
import type { WatchlistItem } from "@/lib/types";

interface WatchlistPanelProps {
  userId: string;
  initialItems: WatchlistItem[];
  filter?: WatchlistFilter;
  onClearFilter?: () => void;
  onOptimisticRemove?: (userFundId: string) => WatchlistItem | null;
  onRollbackRemove?: (item: WatchlistItem) => void;
  globalTimeframe?: ChartTimeframe;
  globalTimeframeEpoch?: number;
  onSelectGlobalTimeframe?: (tf: ChartTimeframe) => void;
}

const NON_ADVISORY_NOTE = "ข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน";

function stripTrailingDisclaimer(text: string): string {
  return text
    .split("\n")
    .filter((ln) => ln.trim() !== NON_ADVISORY_NOTE)
    .join("\n")
    .trim();
}

function formatNum(val: unknown, digits = 2): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  return num.toFixed(digits);
}

function formatAum(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "—";
  if (num >= 1_000_000_000) return `฿${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `฿${(num / 1_000_000).toFixed(1)}M`;
  return `฿${num.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

const SENTIMENT_STYLES: Record<string, string> = {
  Positive: "bg-emerald-500/20 text-emerald-300",
  Negative: "bg-rose-500/20 text-rose-300",
  Neutral: "bg-slate-700/60 text-slate-300",
};

export function WatchlistPanel({
  userId: _userId,
  initialItems,
  filter = "all",
  onClearFilter,
  onOptimisticRemove,
  onRollbackRemove,
  globalTimeframe = "60D",
  globalTimeframeEpoch = 0,
  onSelectGlobalTimeframe,
}: WatchlistPanelProps) {
  const router = useRouter();
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [compareCodes, setCompareCodes] = useState<string[]>([]);
  const [focusedCode, setFocusedCode] = useState<string | "ALL">("ALL");
  const [error, setError] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<Record<string, string>>({});

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const item of initialItems) {
      map[item.userFund.id] =
        item.userFund.alert_nav_drop_pct !== null
          ? String(item.userFund.alert_nav_drop_pct)
          : "";
    }
    setThresholds(map);
  }, [initialItems]);

  const filteredItems = initialItems.filter((item) => {
    if (filter === "oversold") {
      return (
        item.latestNav?.z_score !== null &&
        item.latestNav?.z_score !== undefined &&
        Number(item.latestNav.z_score) <= -2
      );
    }
    if (filter === "alerts") {
      return (
        item.userFund.is_active && item.userFund.alert_nav_drop_pct !== null
      );
    }
    return true;
  });

  const displayedItems =
    focusedCode === "ALL"
      ? filteredItems
      : filteredItems.filter((i) => i.userFund.fund_code === focusedCode);

  async function handleToggleActive(id: string, current: boolean) {
    setBusyCode(id);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("user_funds")
      .update({ is_active: !current })
      .eq("id", id);

    setBusyCode(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.refresh();
  }

  async function handleSaveThreshold(id: string) {
    const raw = (thresholds[id] ?? "").trim();
    let parsed: number | null = null;
    if (raw !== "") {
      const num = Number(raw);
      if (!Number.isFinite(num) || num <= 0) {
        setError("Drop threshold must be a positive number (e.g. 1.5).");
        return;
      }
      parsed = num;
    }

    setBusyCode(id);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("user_funds")
      .update({ alert_nav_drop_pct: parsed })
      .eq("id", id);

    setBusyCode(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSavedId(id);
    setTimeout(() => setSavedId((prev) => (prev === id ? null : prev)), 2000);
    router.refresh();
  }

  async function handleRemove(id: string) {
    setBusyCode(id);
    setError(null);
    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("user_funds")
      .delete()
      .eq("id", id);

    setBusyCode(null);
    setConfirmRemoveId(null);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div aria-live="polite">
        {error && (
          <p className="rounded-md bg-rose-950/60 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">
              Your Watchlist
            </h2>
            {onSelectGlobalTimeframe && (
              <div
                role="group"
                aria-label="Global chart timeframe"
                className="flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-[#111113] p-0.5"
              >
                {(["30D", "60D", "90D", "ALL"] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => onSelectGlobalTimeframe(tf)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                      globalTimeframe === tf
                        ? "bg-zinc-100 font-semibold text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            )}
            {filteredItems.length > 1 && (
              <div className="relative min-w-0 max-w-full">
                <div
                  role="tablist"
                  aria-label="Fund stage view"
                  className="flex touch-pan-x items-center gap-1 overflow-x-auto rounded-lg border border-zinc-800 bg-[#111113] p-0.5 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={focusedCode === "ALL"}
                    onClick={() => setFocusedCode("ALL")}
                    className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      focusedCode === "ALL"
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    All
                  </button>
                  {filteredItems.map((item) => (
                    <button
                      key={item.userFund.fund_code}
                      type="button"
                      role="tab"
                      translate="no"
                      aria-selected={focusedCode === item.userFund.fund_code}
                      onClick={() => setFocusedCode(item.userFund.fund_code)}
                      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        focusedCode === item.userFund.fund_code
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {item.userFund.fund_code}
                    </button>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-lg bg-gradient-to-l from-[#111113] to-transparent"
                />
              </div>
            )}
            {filter !== "all" && (
              <button
                type="button"
                onClick={onClearFilter}
                className="rounded-full border border-zinc-700 bg-zinc-800/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200 hover:border-zinc-500"
              >
                Filter: {filter} ×
              </button>
            )}
          </div>
          {compareCodes.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareCodes([])}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Clear compare ({compareCodes.length})
            </button>
          )}
        </div>

        {compareCodes.length >= 2 && (
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#111215]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-zinc-800 text-[11px] text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Fund</th>
                  <th className="px-4 py-2.5 font-medium">NAV</th>
                  <th className="px-4 py-2.5 font-medium">Daily %</th>
                  <th className="px-4 py-2.5 font-medium">Z-Score</th>
                  <th className="px-4 py-2.5 font-medium">30d Vol</th>
                  <th className="px-4 py-2.5 font-medium">90d DD</th>
                  <th className="px-4 py-2.5 font-medium">Risk</th>
                  <th className="px-4 py-2.5 font-medium">Mgmt Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {initialItems
                  .filter((i) => compareCodes.includes(i.userFund.fund_code))
                  .map(({ userFund, fund, latestNav }) => (
                    <tr key={userFund.fund_code}>
                      <td translate="no" className="px-4 py-2.5 font-semibold text-white">
                        {userFund.fund_code}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {formatNum(latestNav?.nav_value, 4)}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {latestNav?.daily_pct_change !== null &&
                        latestNav?.daily_pct_change !== undefined
                          ? `${Number(latestNav.daily_pct_change) > 0 ? "+" : ""}${formatNum(latestNav.daily_pct_change, 2)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {formatNum(latestNav?.z_score, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {latestNav?.volatility_30d !== null &&
                        latestNav?.volatility_30d !== undefined
                          ? `${formatNum(latestNav.volatility_30d, 2)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {latestNav?.drawdown_90d_pct !== null &&
                        latestNav?.drawdown_90d_pct !== undefined
                          ? `${formatNum(latestNav.drawdown_90d_pct, 2)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {fund?.risk_spectrum ? `${fund.risk_spectrum}/8` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-200">
                        {fund?.management_fee_pct !== null &&
                        fund?.management_fee_pct !== undefined
                          ? `${formatNum(fund.management_fee_pct, 2)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {displayedItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
            {initialItems.length === 0
              ? "No funds in your watchlist yet. Use the search panel on the right to add up to 5 funds."
              : "No funds match the active filter."}
          </p>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 ${
              focusedCode === "ALL" && displayedItems.length > 1
                ? "md:grid-cols-2"
                : ""
            }`}
          >
            {displayedItems.map(
              ({
                userFund,
                fundName,
                fund,
                latestNav,
                navHistory,
                latestBrief,
                dcaTransactions,
                isSyncing,
                syncStage,
              }) => {
                const rawPct = latestNav?.daily_pct_change;
                const pct =
                  rawPct !== null &&
                  rawPct !== undefined &&
                  Number.isFinite(Number(rawPct))
                    ? Number(rawPct)
                    : null;
                const pctColor =
                  pct === null
                    ? "text-slate-300"
                    : pct > 0
                      ? "text-emerald-400"
                      : pct < 0
                        ? "text-rose-400"
                        : "text-slate-300";

                const thresholdInputId = `threshold-${userFund.id}`;
                const isConfirmingRemove = confirmRemoveId === userFund.id;
                const top5 = Array.isArray(fund?.top5_holdings)
                  ? fund.top5_holdings
                  : [];

                return (
                  <article
                    key={userFund.id}
                    className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-[#111113] px-5 transition-colors duration-150 ease-out hover:border-zinc-700"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 py-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            translate="no"
                            className="text-lg font-bold tracking-tight text-white"
                          >
                            {userFund.fund_code}
                          </h3>
                          {fund?.risk_spectrum && (
                            <span className="rounded-md border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-200">
                              Risk {fund.risk_spectrum}
                            </span>
                          )}
                          {fund?.tax_type && (
                            <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
                              {fund.tax_type}
                            </span>
                          )}
                          {fund?.aimc_category && (
                            <span className="max-w-[240px] truncate rounded-md bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">
                              {fund.aimc_category}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-zinc-400">
                          {fundName}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCompareCodes((prev) =>
                              prev.includes(userFund.fund_code)
                                ? prev.filter((c) => c !== userFund.fund_code)
                                : [...prev, userFund.fund_code]
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                            compareCodes.includes(userFund.fund_code)
                              ? "border-zinc-400 bg-zinc-800 text-white"
                              : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          Compare
                        </button>
                        <button
                          type="button"
                          disabled={busyCode === userFund.id}
                          onClick={() =>
                            handleToggleActive(userFund.id, userFund.is_active)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium transition-colors hover:border-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                            userFund.is_active ? "text-emerald-400" : "text-zinc-400"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              userFund.is_active ? "bg-emerald-500" : "bg-zinc-600"
                            }`}
                          />
                          {userFund.is_active ? "Active" : "Paused"}
                        </button>

                        {isConfirmingRemove ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyCode === userFund.id}
                              onClick={() => handleRemove(userFund.id)}
                              className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 transition-colors hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyCode === userFund.id}
                            onClick={() => setConfirmRemoveId(userFund.id)}
                            className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 py-3.5 tabular-nums sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] text-zinc-400">
                          NAV ({latestNav?.nav_date ?? "—"})
                        </p>
                        <p className="text-base font-semibold text-white">
                          {formatNum(latestNav?.nav_value, 4)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-400">Daily %</p>
                        <p className={`text-base font-semibold ${pctColor}`}>
                          {pct !== null
                            ? `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-400">Buy / Sell</p>
                        <p className="text-xs font-medium text-zinc-200">
                          {formatNum(latestNav?.buy_price, 4)} /{" "}
                          {formatNum(latestNav?.sell_price, 4)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-400">AUM</p>
                        <p className="text-sm font-semibold text-zinc-200">
                          {formatAum(latestNav?.net_asset)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 py-3.5">
                      <NavSparkline
                        history={navHistory}
                        dcaTransactions={dcaTransactions}
                        globalTimeframe={globalTimeframe}
                        globalTimeframeEpoch={globalTimeframeEpoch}
                      />

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <ZScoreGauge value={latestNav?.z_score} />
                        <RiskSpectrumBar level={fund?.risk_spectrum} />
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1 tabular-nums sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] text-zinc-500">MA30</p>
                        <p className="text-xs font-semibold text-zinc-200">
                          {formatNum(latestNav?.ma_30, 4)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">MA90</p>
                        <p className="text-xs font-semibold text-zinc-200">
                          {formatNum(latestNav?.ma_90, 4)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">30d Vol</p>
                        <p className="text-xs font-semibold text-zinc-200">
                          {latestNav?.volatility_30d !== null &&
                          latestNav?.volatility_30d !== undefined
                            ? `${formatNum(latestNav.volatility_30d, 2)}%`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">90d Drawdown</p>
                        <p className="text-xs font-semibold text-zinc-200">
                          {latestNav?.drawdown_90d_pct !== null &&
                          latestNav?.drawdown_90d_pct !== undefined
                            ? `${formatNum(latestNav.drawdown_90d_pct, 2)}%`
                            : "—"}
                        </p>
                      </div>
                    </div>
                    </div>

                    {(fund?.management_fee_pct !== null &&
                      fund?.management_fee_pct !== undefined) ||
                    fund?.dividend_policy ||
                    top5.length > 0 ? (
                      <details className="mt-3 rounded-lg border border-zinc-800/60 bg-zinc-950/40 px-3.5 py-2 text-xs">
                        <summary className="cursor-pointer font-medium text-zinc-300 hover:text-white">
                          Fund Details &amp; Top 5 Holdings
                        </summary>
                        <div className="mt-2 space-y-2 border-t border-zinc-800/60 pt-2 text-zinc-400">
                          <div className="flex flex-wrap gap-4 tabular-nums">
                            <span>
                              Mgmt Fee:{" "}
                              <strong className="text-zinc-200">
                                {fund?.management_fee_pct !== null &&
                                fund?.management_fee_pct !== undefined
                                  ? `${formatNum(fund.management_fee_pct, 2)}%`
                                  : "—"}
                              </strong>
                            </span>
                            <span>
                              Dividend:{" "}
                              <strong className="text-zinc-200">
                                {fund?.dividend_policy === "Y"
                                  ? "Yes"
                                  : fund?.dividend_policy === "N"
                                    ? "No"
                                    : fund?.dividend_policy ?? "—"}
                              </strong>
                            </span>
                          </div>
                          {top5.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {top5.map((h, idx) => (
                                <span
                                  key={`${h.name}-${idx}`}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-[#18181B] px-2 py-1 text-[11px] text-zinc-300"
                                >
                                  <span className="max-w-[180px] truncate">
                                    {h.name}
                                  </span>
                                  {h.ratio !== null && h.ratio !== undefined && (
                                    <span className="tabular-nums text-zinc-500">
                                      {formatNum(h.ratio, 1)}%
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="pt-1 text-[11px] text-zinc-500">
                              Top 5 holdings not available from SEC API
                            </p>
                          )}
                        </div>
                      </details>
                    ) : null}

                    {(() => {
                      const units = Number(userFund.units || 0);
                      const avgCost = Number(userFund.avg_cost || 0);
                      const nav = latestNav?.nav_value ? Number(latestNav.nav_value) : null;
                      const firstDate =
                        userFund.first_buy_date ||
                        dcaTransactions[dcaTransactions.length - 1]?.tx_date ||
                        null;
                      const daysHeld = firstDate
                        ? Math.max(
                            0,
                            Math.floor(
                              (Date.now() - new Date(firstDate).getTime()) / 86400000
                            )
                          )
                        : null;
                      const val = units > 0 && nav !== null ? units * nav : null;
                      const cost = units * avgCost;
                      const pl = val !== null ? val - cost : null;
                      const plPct = pl !== null && cost > 0 ? (pl / cost) * 100 : null;

                      return (
                        <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs tabular-nums">
                          {units > 0 ? (
                            <div className="flex flex-wrap items-center gap-4">
                              <span>
                                <span className="text-zinc-500">Value </span>
                                <strong className="font-mono text-white">
                                  {val !== null ? `฿${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                                </strong>
                              </span>
                              <span>
                                <span className="text-zinc-500">Avg </span>
                                <span className="font-mono text-zinc-200">
                                  {avgCost > 0 ? avgCost.toFixed(4) : "—"}
                                </span>
                              </span>
                              <span>
                                <span className="text-zinc-500">P/L </span>
                                <span
                                  className={`font-mono font-medium ${
                                    pl !== null
                                      ? pl > 0
                                        ? "text-emerald-400"
                                        : pl < 0
                                          ? "text-rose-400"
                                          : "text-zinc-300"
                                      : "text-zinc-400"
                                  }`}
                                >
                                  {pl !== null
                                    ? `${pl >= 0 ? "+" : ""}฿${pl.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${plPct !== null ? ` (${plPct >= 0 ? "+" : ""}${plPct.toFixed(1)}%)` : ""}`
                                    : "—"}
                                </span>
                              </span>
                              {daysHeld !== null && (
                                <span className="text-zinc-400">
                                  {daysHeld}d held
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-zinc-500">
                              {isSyncing
                                ? syncStage === 3
                                  ? "3/3 Computing indicators…"
                                  : syncStage === 2
                                    ? "2/3 Fetching SEC NAV…"
                                    : "1/3 Adding to watchlist…"
                                : "No position tracked"}
                            </span>
                          )}
                          <div className="flex items-center gap-2">
                            {userFund.alert_nav_drop_pct !== null && (
                              <Link
                                href="/config"
                                className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300 hover:border-zinc-600"
                              >
                                Alert -{userFund.alert_nav_drop_pct}%
                              </Link>
                            )}
                            <Link
                              href="/config"
                              className="rounded border border-zinc-800 bg-[#18181B] px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                            >
                              + DCA / Config
                            </Link>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-200">
                          Daily Market Brief{" "}
                          {latestBrief ? `(${latestBrief.brief_date})` : ""}
                        </span>
                        {latestBrief && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              SENTIMENT_STYLES[latestBrief.sentiment] ??
                              SENTIMENT_STYLES.Neutral
                            }`}
                          >
                            {latestBrief.sentiment}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                        {latestBrief
                          ? stripTrailingDisclaimer(latestBrief.summary_3_lines)
                          : "No market brief generated yet for this fund."}
                      </p>
                      <p className="mt-2 text-[11px] text-zinc-500">
                        Synthesized by Gemini · {NON_ADVISORY_NOTE}
                      </p>
                    </div>
                  </article>
                );
              }
            )}
          </div>
        )}
      </section>
    </div>
  );
}
