"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PortfolioMoodWidget } from "@/components/PortfolioMoodWidget";
import { FundSearchPanel } from "@/components/FundSearchPanel";
import type { ChartTimeframe } from "@/components/NavSparkline";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import type { FundMaster, LineLinkCode, UserFund, WatchlistItem } from "@/lib/types";

export type WatchlistFilter = "all" | "oversold" | "alerts";

interface DashboardWorkspaceProps {
  userId: string;
  items: WatchlistItem[];
  lineUserId: string | null;
  initialCode: LineLinkCode | null;
  watchlistLimit: number;
}

export function DashboardWorkspace({
  userId,
  items: initialItems,
  watchlistLimit,
}: DashboardWorkspaceProps) {
  const [items, setItems] = useState<WatchlistItem[]>(initialItems);
  const [filter, setFilter] = useState<WatchlistFilter>("all");
  const [globalTimeframe, setGlobalTimeframe] = useState<ChartTimeframe>("60D");
  const [globalTimeframeEpoch, setGlobalTimeframeEpoch] = useState(0);
  const [moodMode, setMoodMode] = useState<"floating" | "docked">("floating");

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    try {
      const savedTf = window.localStorage.getItem("tfa_timeframe");
      if (
        savedTf === "30D" ||
        savedTf === "60D" ||
        savedTf === "90D" ||
        savedTf === "ALL"
      ) {
        setGlobalTimeframe(savedTf);
      }
      const savedMode = window.localStorage.getItem("tfa_mood_mode");
      if (savedMode === "docked" || savedMode === "floating") {
        setMoodMode(savedMode);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function handleSelectGlobalTimeframe(tf: ChartTimeframe) {
    setGlobalTimeframe(tf);
    setGlobalTimeframeEpoch((e) => e + 1);
    try {
      window.localStorage.setItem("tfa_timeframe", tf);
    } catch {
      // ignore
    }
  }

  function handleToggleMoodMode() {
    setMoodMode((prev) => {
      const next = prev === "floating" ? "docked" : "floating";
      try {
        window.localStorage.setItem("tfa_mood_mode", next);
      } catch {
        // ignore
      }
      return next;
    });
  }

  function handleSyncStage(fundCode: string, stage: 1 | 2 | 3) {
    setItems((prev) =>
      prev.map((i) =>
        i.userFund.fund_code === fundCode
          ? { ...i, isSyncing: true, syncStage: stage }
          : i
      )
    );
  }

  function handleOptimisticAdd(
    fund: FundMaster,
    userFund: UserFund,
    isSyncing: boolean
  ) {
    setItems((prev) => {
      if (prev.some((i) => i.userFund.fund_code === userFund.fund_code)) {
        return prev;
      }
      return [
        ...prev,
        {
          userFund,
          fundName: fund.fund_name,
          fund,
          latestNav: null,
          navHistory: [],
          latestBrief: null,
          dcaTransactions: [],
          isSyncing,
          syncStage: isSyncing ? 1 : undefined,
        },
      ];
    });
  }

  function handleOptimisticRemove(userFundId: string): WatchlistItem | null {
    const removed = items.find((i) => i.userFund.id === userFundId) ?? null;
    if (removed) {
      setItems((prev) => prev.filter((i) => i.userFund.id !== userFundId));
    }
    return removed;
  }

  function handleRollbackRemove(removed: WatchlistItem) {
    setItems((prev) =>
      prev.some((i) => i.userFund.id === removed.userFund.id)
        ? prev
        : [...prev, removed]
    );
  }

  const oversoldCount = items.filter(
    (i) =>
      i.latestNav?.z_score !== null &&
      i.latestNav?.z_score !== undefined &&
      Number(i.latestNav.z_score) <= -2
  ).length;

  const activeAlertsCount = items.filter(
    (i) => i.userFund.is_active && i.userFund.alert_nav_drop_pct !== null
  ).length;

  const zValues = items
    .map((i) => i.latestNav?.z_score)
    .filter((z): z is number => z !== null && z !== undefined && Number.isFinite(Number(z)))
    .map(Number);
  const avgZ =
    zValues.length > 0
      ? zValues.reduce((a, b) => a + b, 0) / zValues.length
      : null;

  const watchedCodes = items.map((i) => i.userFund.fund_code);

  const heldFunds = items
    .map((i) => {
      const units = Number(i.userFund.units || 0);
      const avgCost = Number(i.userFund.avg_cost || 0);
      const nav = i.latestNav?.nav_value ? Number(i.latestNav.nav_value) : null;
      if (units <= 0 || nav === null) return null;
      const value = units * nav;
      const cost = units * avgCost;
      return { code: i.userFund.fund_code, value, cost };
    })
    .filter((x): x is { code: string; value: number; cost: number } => x !== null);

  const totalValue = heldFunds.reduce((s, f) => s + f.value, 0);
  const totalCost = heldFunds.reduce((s, f) => s + f.cost, 0);
  const totalPl = totalValue - totalCost;
  const totalPlPct = totalCost > 0 ? (totalPl / totalCost) * 100 : null;
  const allocColors = ["bg-zinc-200", "bg-zinc-400", "bg-zinc-500", "bg-zinc-600", "bg-zinc-700"];

  return (
    <>
      {heldFunds.length > 0 && (
        <section
          aria-label="Portfolio Summary"
          className="mb-4 rounded-xl border border-zinc-800 bg-[#111215] px-4 py-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 tabular-nums">
              <div>
                <p className="text-[11px] text-zinc-400">Total Value</p>
                <p className="font-mono text-base font-semibold text-white">
                  ฿{totalValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Total Cost</p>
                <p className="font-mono text-sm font-medium text-zinc-200">
                  ฿{totalCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Unrealized P/L</p>
                <p
                  className={`font-mono text-sm font-semibold ${
                    totalPl > 0
                      ? "text-emerald-400"
                      : totalPl < 0
                        ? "text-rose-400"
                        : "text-zinc-300"
                  }`}
                >
                  {totalPl >= 0 ? "+" : ""}฿
                  {totalPl.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {totalPlPct !== null &&
                    ` (${totalPlPct >= 0 ? "+" : ""}${totalPlPct.toFixed(2)}%)`}
                </p>
              </div>
            </div>
            <Link
              href="/config"
              className="text-xs font-medium text-zinc-400 transition-colors hover:text-white"
            >
              Manage in Config →
            </Link>
          </div>
          {totalValue > 0 && (
            <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              {heldFunds.map((f, idx) => (
                <div
                  key={f.code}
                  title={`${f.code}: ${((f.value / totalValue) * 100).toFixed(1)}%`}
                  className={allocColors[idx % allocColors.length]}
                  style={{ width: `${(f.value / totalValue) * 100}%` }}
                />
              ))}
            </div>
          )}
        </section>
      )}
      <section
        aria-label="Portfolio Pulse"
        className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
            filter === "all"
              ? "border-zinc-600 bg-[#18181B]"
              : "border-zinc-800 bg-[#111215] hover:border-zinc-700"
          }`}
        >
          <p className="text-[11px] font-medium text-zinc-400">Watched Funds</p>
          <p className="mt-1 tabular-nums text-lg font-semibold text-white">
            {items.length} <span className="text-xs text-zinc-500">/ {watchlistLimit}</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((prev) => (prev === "oversold" ? "all" : "oversold"))
          }
          className={`rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
            filter === "oversold"
              ? "border-rose-500/60 bg-rose-950/20"
              : "border-zinc-800 bg-[#111215] hover:border-zinc-700"
          }`}
        >
          <p className="text-[11px] font-medium text-zinc-400">
            Oversold Signals
          </p>
          <p className="mt-1 tabular-nums text-lg font-semibold text-rose-400">
            {oversoldCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((prev) => (prev === "alerts" ? "all" : "alerts"))
          }
          className={`rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
            filter === "alerts"
              ? "border-zinc-500 bg-zinc-900"
              : "border-zinc-800 bg-[#111215] hover:border-zinc-700"
          }`}
        >
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                activeAlertsCount > 0 ? "bg-emerald-500" : "bg-zinc-600"
              }`}
            />
            Active Alerts
          </p>
          <p className="mt-1 tabular-nums text-lg font-semibold text-white">
            {activeAlertsCount}
          </p>
        </button>

        <div className="rounded-xl border border-zinc-800 bg-[#111215] px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-400">
            Avg 30d Z-Score
          </p>
          <p
            className={`mt-1 tabular-nums text-lg font-semibold ${
              avgZ !== null && avgZ <= -2
                ? "text-rose-400"
                : avgZ !== null && avgZ >= 2
                  ? "text-amber-400"
                  : "text-zinc-200"
            }`}
          >
            {avgZ !== null ? avgZ.toFixed(2) : "—"}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <WatchlistPanel
            userId={userId}
            initialItems={items}
            filter={filter}
            onClearFilter={() => setFilter("all")}
            onOptimisticRemove={handleOptimisticRemove}
            onRollbackRemove={handleRollbackRemove}
            globalTimeframe={globalTimeframe}
            globalTimeframeEpoch={globalTimeframeEpoch}
            onSelectGlobalTimeframe={handleSelectGlobalTimeframe}
          />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:col-span-4">
          {moodMode === "docked" && (
            <PortfolioMoodWidget
              items={items}
              mode="docked"
              onToggleMode={handleToggleMoodMode}
            />
          )}
          <FundSearchPanel
            userId={userId}
            watchedCodes={watchedCodes}
            watchedCount={items.length}
            watchlistLimit={watchlistLimit}
            onOptimisticAdd={handleOptimisticAdd}
            onSyncStage={handleSyncStage}
          />

          <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
            <h2 className="text-sm font-semibold text-white">Watchlist Signals</h2>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Latest sentiment &amp; 30d Z-Score across your watchlist.
            </p>
            {items.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">
                Add a fund to see live signals.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {items.map(({ userFund, latestNav, latestBrief }) => {
                  const firstLine = latestBrief?.summary_3_lines
                    ?.split("\n")
                    .find((l) => l.trim().length > 0);
                  const dailyPct =
                    latestNav?.daily_pct_change !== null &&
                    latestNav?.daily_pct_change !== undefined
                      ? Number(latestNav.daily_pct_change)
                      : null;
                  const dotColor =
                    dailyPct !== null && dailyPct > 0
                      ? "bg-emerald-500"
                      : dailyPct !== null && dailyPct < 0
                        ? "bg-rose-500"
                        : "bg-zinc-500";
                  return (
                    <li
                      key={userFund.fund_code}
                      className="rounded-lg border border-zinc-800/80 bg-[#18181B] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                          <span
                            translate="no"
                            className="text-xs font-semibold text-white"
                          >
                            {userFund.fund_code}
                          </span>
                        </div>
                        <span className="tabular-nums text-[11px] text-zinc-400">
                          Z:{" "}
                          {latestNav?.z_score !== null &&
                          latestNav?.z_score !== undefined
                            ? Number(latestNav.z_score).toFixed(2)
                            : "—"}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                        {firstLine ?? "Pending AI brief."}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {moodMode === "floating" && (
        <PortfolioMoodWidget
          items={items}
          mode="floating"
          onToggleMode={handleToggleMoodMode}
        />
      )}
    </>
  );
}
