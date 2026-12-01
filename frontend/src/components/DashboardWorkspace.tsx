"use client";

import { useState } from "react";
import { PortfolioMoodWidget } from "@/components/PortfolioMoodWidget";
import { FundSearchPanel } from "@/components/FundSearchPanel";
import { LineLinkPanel } from "@/components/LineLinkPanel";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import type { LineLinkCode, WatchlistItem } from "@/lib/types";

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
  items,
  lineUserId,
  initialCode,
  watchlistLimit,
}: DashboardWorkspaceProps) {
  const [filter, setFilter] = useState<WatchlistFilter>("all");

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

  return (
    <>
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
          />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:col-span-4">
          <PortfolioMoodWidget items={items} />
          <FundSearchPanel
            userId={userId}
            watchedCodes={watchedCodes}
            watchedCount={items.length}
            watchlistLimit={watchlistLimit}
          />
          <LineLinkPanel
            userId={userId}
            initialLineUserId={lineUserId}
            initialCode={initialCode}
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
                  const dotColor =
                    latestBrief?.sentiment === "Positive"
                      ? "bg-emerald-400"
                      : latestBrief?.sentiment === "Negative"
                        ? "bg-rose-400"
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
    </>
  );
}
