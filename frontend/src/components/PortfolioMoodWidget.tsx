"use client";

import { useState } from "react";
import type { WatchlistItem } from "@/lib/types";
import { computeWatchlistMood, type WatchlistMood } from "@/lib/watchlistMood";

interface PortfolioMoodWidgetProps {
  items: WatchlistItem[];
}

const FACE_PATTERNS: Record<WatchlistMood, { base: string[]; hover: string[] }> = {
  UPBEAT: {
    base: [
      "...........",
      "..#.....#..",
      ".#.#...#.#.",
      "...........",
      "..#.....#..",
      "...#####...",
      "...........",
    ],
    hover: [
      "...........",
      "...........",
      ".###...###.",
      "...........",
      "..#.....#..",
      "...#####...",
      "...........",
    ],
  },
  STEADY: {
    base: [
      "...........",
      "...........",
      "..##...##..",
      "..##...##..",
      "...........",
      "...#####...",
      "...........",
    ],
    hover: [
      "...........",
      "...........",
      "...........",
      "..##...##..",
      "...........",
      "...#####...",
      "...........",
    ],
  },
  PRESSURED: {
    base: [
      "...........",
      "...........",
      "..##...##..",
      "..##...##..",
      "...........",
      "...#####...",
      "..#.....#..",
    ],
    hover: [
      "...........",
      "..##...##..",
      "...........",
      "...........",
      "...#####...",
      "..#.....#..",
      "...........",
    ],
  },
  "DEEP DIP": {
    base: [
      "...........",
      ".#.#...#.#.",
      "..#.....#..",
      ".#.#...#.#.",
      "...........",
      "...#####...",
      "...........",
    ],
    hover: [
      "...........",
      ".###...###.",
      "..#.....#..",
      "..#.....#..",
      "...........",
      "..#######..",
      "...........",
    ],
  },
};

export function PortfolioMoodWidget({ items }: PortfolioMoodWidgetProps) {
  const [hovered, setHovered] = useState(false);

  if (items.length === 0) {
    return (
      <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Watchlist Mood</h2>
          <span className="font-mono text-[11px] text-zinc-500">Aggregate</span>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Add a fund to monitor aggregate watchlist mood.
        </p>
      </section>
    );
  }

  const {
    mood,
    dotColor,
    labelColor,
    summary,
    avgDailyPct,
    avgZScore,
    upCount,
    flatCount,
    downCount,
    oversoldCount,
    dailyCount,
    zCount,
  } = computeWatchlistMood(items);

  const pattern = hovered
    ? FACE_PATTERNS[mood].hover
    : FACE_PATTERNS[mood].base;

  const totalBreadth = dailyCount || 1;
  const upPct = (upCount / totalBreadth) * 100;
  const flatPct = (flatCount / totalBreadth) * 100;
  const downPct = (downCount / totalBreadth) * 100;

  return (
    <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">Watchlist Mood</h2>
        <span className="font-mono text-[11px] text-zinc-500">
          {items.length} {items.length === 1 ? "fund" : "funds"}
        </span>
      </div>

      <div className="mt-3 flex items-stretch gap-3.5">
        {/* Left: 11x7 LED Dot-Matrix Face */}
        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="flex shrink-0 items-center justify-center rounded-lg border border-zinc-800/80 bg-[#09090B] p-2.5"
          aria-label={`Watchlist mood indicator: ${mood}`}
        >
          <svg
            viewBox="0 0 88 56"
            className="h-[62px] w-[96px]"
            role="img"
            aria-hidden="true"
          >
            {pattern.map((rowStr, rIdx) =>
              rowStr.split("").map((ch, cIdx) => (
                <circle
                  key={`${rIdx}-${cIdx}`}
                  cx={cIdx * 8 + 4}
                  cy={rIdx * 8 + 4}
                  r="2.4"
                  fill={ch === "#" ? dotColor : "#27272A"}
                  className="transition-colors duration-150"
                />
              ))
            )}
          </svg>
        </div>

        {/* Right: Unified Portfolio Telemetry */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <p className={`font-mono text-xs font-bold tracking-wider ${labelColor}`}>
              {mood}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
              {summary}
            </p>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
            <div>
              <p className="text-[10px] text-zinc-500">Avg Daily</p>
              <p
                className={`font-mono text-xs font-semibold ${
                  avgDailyPct !== null && avgDailyPct > 0
                    ? "text-emerald-400"
                    : avgDailyPct !== null && avgDailyPct < 0
                      ? "text-rose-400"
                      : "text-zinc-200"
                }`}
              >
                {avgDailyPct !== null
                  ? `${avgDailyPct > 0 ? "+" : ""}${avgDailyPct.toFixed(2)}%`
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Avg 30d Z</p>
              <p
                className={`font-mono text-xs font-semibold ${
                  avgZScore !== null && avgZScore <= -1.5
                    ? "text-rose-400"
                    : avgZScore !== null && avgZScore >= 1.5
                      ? "text-amber-400"
                      : "text-zinc-200"
                }`}
              >
                {avgZScore !== null ? avgZScore.toFixed(2) : "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Oversold</p>
              <p className="font-mono text-xs font-semibold text-zinc-200">
                {oversoldCount}/{zCount}
              </p>
            </div>
          </div>

          <div className="mt-2">
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              {upPct > 0 && (
                <div
                  className="bg-emerald-500"
                  style={{ width: `${upPct}%` }}
                />
              )}
              {flatPct > 0 && (
                <div
                  className="bg-zinc-600"
                  style={{ width: `${flatPct}%` }}
                />
              )}
              {downPct > 0 && (
                <div
                  className="bg-rose-500"
                  style={{ width: `${downPct}%` }}
                />
              )}
            </div>
            <p className="mt-1 text-[10px] tabular-nums text-zinc-500">
              {upCount} Up · {flatCount} Flat · {downCount} Down
            </p>
          </div>
        </div>
      </div>

      {/* Bottom: Compact Contributor Strip */}
      <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-zinc-800/70 pt-3">
        {items.map((item) => {
          const code = item.userFund.fund_code;
          const pct = item.latestNav?.daily_pct_change;
          const pctNum = pct !== null && pct !== undefined ? Number(pct) : null;
          const pctColor =
            pctNum !== null && pctNum > 0
              ? "text-emerald-400"
              : pctNum !== null && pctNum < 0
                ? "text-rose-400"
                : "text-zinc-400";
          return (
            <span
              key={code}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800/80 bg-[#18181B] px-2 py-1 text-[11px] tabular-nums"
            >
              <span translate="no" className="font-medium text-zinc-200">
                {code}
              </span>
              <span className={`font-mono ${pctColor}`}>
                {pctNum !== null
                  ? `${pctNum > 0 ? "+" : ""}${pctNum.toFixed(2)}%`
                  : "—"}
              </span>
            </span>
          );
        })}
      </div>
    </section>
  );
}
