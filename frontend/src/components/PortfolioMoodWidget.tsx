"use client";

import { useEffect, useRef, useState } from "react";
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
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [idleBlink, setIdleBlink] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setIdleBlink(true);
      blinkTimeout = window.setTimeout(() => setIdleBlink(false), 180);
    }, 4500);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout !== undefined) window.clearTimeout(blinkTimeout);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (items.length === 0) {
    return null;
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

  const pattern =
    hovered || idleBlink ? FACE_PATTERNS[mood].hover : FACE_PATTERNS[mood].base;

  const totalBreadth = dailyCount || 1;
  const upPct = (upCount / totalBreadth) * 100;
  const flatPct = (flatCount / totalBreadth) * 100;
  const downPct = (downCount / totalBreadth) * 100;

  const avgDailyColor =
    avgDailyPct !== null && avgDailyPct > 0
      ? "text-emerald-400"
      : avgDailyPct !== null && avgDailyPct < 0
        ? "text-rose-400"
        : "text-zinc-300";

  return (
    <div
      ref={containerRef}
      className="fixed bottom-20 right-4 z-40 flex flex-col items-end sm:bottom-5 sm:right-5"
    >
      {open && (
        <section
          role="dialog"
          aria-label="Watchlist Mood Details"
          className="mb-2.5 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-[#111215]/95 p-4 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                Watchlist Mood
              </h2>
              <span className="font-mono text-[11px] text-zinc-500">
                {items.length} {items.length === 1 ? "fund" : "funds"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Watchlist Mood"
              className="rounded-md px-1.5 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400"
            >
              ×
            </button>
          </div>

          <div className="mt-3 flex items-stretch gap-3">
            <div className="flex shrink-0 items-center justify-center rounded-lg border border-zinc-800/80 bg-[#09090B] p-2">
              <svg
                viewBox="0 0 88 56"
                className="h-[54px] w-[84px]"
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

            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <div>
                <p
                  className={`font-mono text-xs font-bold tracking-wider ${labelColor}`}
                >
                  {mood}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
                  {summary}
                </p>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <p className="text-[10px] text-zinc-500">Avg Daily</p>
                  <p className={`font-mono text-xs font-semibold ${avgDailyColor}`}>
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
            </div>
          </div>

          <div className="mt-3">
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              {upPct > 0 && (
                <div className="bg-emerald-500" style={{ width: `${upPct}%` }} />
              )}
              {flatPct > 0 && (
                <div className="bg-zinc-600" style={{ width: `${flatPct}%` }} />
              )}
              {downPct > 0 && (
                <div className="bg-rose-500" style={{ width: `${downPct}%` }} />
              )}
            </div>
            <p className="mt-1 text-[10px] tabular-nums text-zinc-500">
              {upCount} Up · {flatCount} Flat · {downCount} Down
            </p>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-800/70 pt-2.5">
            {items.map((item) => {
              const code = item.userFund.fund_code;
              const pct = item.latestNav?.daily_pct_change;
              const pctNum =
                pct !== null && pct !== undefined ? Number(pct) : null;
              const pctColor =
                pctNum !== null && pctNum > 0
                  ? "text-emerald-400"
                  : pctNum !== null && pctNum < 0
                    ? "text-rose-400"
                    : "text-zinc-400";
              return (
                <span
                  key={code}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800/80 bg-[#18181B] px-2 py-0.5 text-[11px] tabular-nums"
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
      )}

      {/* Collapsed Trigger Pod */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-expanded={open}
        aria-label={`Watchlist Mood: ${mood}. Click to ${open ? "collapse" : "expand"}`}
        className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/95 px-3 py-2 shadow-2xl backdrop-blur-md transition-colors duration-150 hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
      >
        <svg
          viewBox="0 0 88 56"
          className="h-8 w-12 shrink-0"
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
        <div className="text-left">
          <p className={`font-mono text-[11px] font-bold tracking-wider ${labelColor}`}>
            {mood}
          </p>
          <p className={`font-mono text-[11px] tabular-nums ${avgDailyColor}`}>
            {avgDailyPct !== null
              ? `${avgDailyPct > 0 ? "+" : ""}${avgDailyPct.toFixed(2)}%`
              : "—"}
          </p>
        </div>
      </button>
    </div>
  );
}
