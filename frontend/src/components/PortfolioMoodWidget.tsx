"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { WatchlistItem } from "@/lib/types";
import { computeWatchlistMood, type WatchlistMood } from "@/lib/watchlistMood";

interface PortfolioMoodWidgetProps {
  items: WatchlistItem[];
  mode?: "floating" | "docked";
  onToggleMode?: () => void;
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

export function PortfolioMoodWidget({
  items,
  mode = "floating",
  onToggleMode,
}: PortfolioMoodWidgetProps) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [idleBlink, setIdleBlink] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("tfa_mood_pos");
      if (raw) {
        const parsed = JSON.parse(raw) as { x?: number; y?: number };
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          setPos({
            x: Math.max(12, Math.min(window.innerWidth - 180, parsed.x)),
            y: Math.max(72, Math.min(window.innerHeight - 110, parsed.y)),
          });
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
    if (!open || mode !== "floating") return;
    function handleMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, mode]);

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

  const cardContent = (
    <>
      <div className="mt-3 flex items-stretch gap-3">
        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="tfa-led-bezel flex shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090B] p-2"
        >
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
          {upPct > 0 && <div className="bg-emerald-500" style={{ width: `${upPct}%` }} />}
          {flatPct > 0 && <div className="bg-zinc-600" style={{ width: `${flatPct}%` }} />}
          {downPct > 0 && <div className="bg-rose-500" style={{ width: `${downPct}%` }} />}
        </div>
        <p className="mt-1 text-[10px] tabular-nums text-zinc-500">
          {upCount} Up · {flatCount} Flat · {downCount} Down
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-800/70 pt-2.5">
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
    </>
  );

  if (mode === "docked") {
    return (
      <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Watchlist Mood</h2>
            <span className="font-mono text-[11px] text-zinc-500">
              {items.length} {items.length === 1 ? "fund" : "funds"}
            </span>
          </div>
          {onToggleMode && (
            <button
              type="button"
              onClick={onToggleMode}
              className="rounded border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
            >
              Float
            </button>
          )}
        </div>
        {cardContent}
      </section>
    );
  }

  function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
    const rect = containerRef.current?.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect ? rect.left : window.innerWidth - 180,
      origY: rect ? rect.top : window.innerHeight - 100,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
      const minBottom = window.innerWidth < 640 ? 120 : 72;
      const nextX = Math.max(12, Math.min(window.innerWidth - 180, dragRef.current.origX + dx));
      const nextY = Math.max(72, Math.min(window.innerHeight - minBottom, dragRef.current.origY + dy));
      setPos({ x: nextX, y: nextY });
    }
  }

  function handlePointerUp() {
    if (!dragRef.current) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current = null;
    if (wasMoved && pos) {
      try {
        window.localStorage.setItem("tfa_mood_pos", JSON.stringify(pos));
      } catch {
        // ignore
      }
      return;
    }
    setOpen((v) => !v);
  }

  const openBelow = pos !== null && pos.y < 280;
  const alignLeft = pos !== null && pos.x < 180;

  return (
    <div
      ref={containerRef}
      style={pos ? { left: `${pos.x}px`, top: `${pos.y}px` } : undefined}
      className={`fixed z-40 flex flex-col ${
        alignLeft ? "items-start" : "items-end"
      } ${pos ? "" : "bottom-20 right-4 sm:bottom-5 sm:right-5"}`}
    >
      {open && (
        <section
          role="dialog"
          aria-label="Watchlist Mood Details"
          className={`tfa-mood-pod w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-[#111215]/95 p-4 shadow-2xl backdrop-blur-md ${
            openBelow ? "order-2 mt-2.5" : "mb-2.5"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Watchlist Mood</h2>
              <span className="font-mono text-[11px] text-zinc-500">
                {items.length} {items.length === 1 ? "fund" : "funds"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {onToggleMode && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onToggleMode();
                  }}
                  className="rounded border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-600 hover:text-white"
                >
                  Dock
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Watchlist Mood"
                className="rounded-md px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                ×
              </button>
            </div>
          </div>
          {cardContent}
        </section>
      )}

      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-expanded={open}
        aria-label={`Watchlist Mood: ${mood}. Drag to move or click to ${open ? "collapse" : "expand"}`}
        className="tfa-mood-pod flex cursor-grab touch-none items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/95 px-3 py-2 shadow-2xl backdrop-blur-md transition-colors duration-150 hover:border-zinc-600 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
      >
        <div className="tfa-led-bezel rounded-md border border-zinc-800 bg-[#09090B] p-1">
          <svg
            viewBox="0 0 88 56"
            className="h-7 w-11 shrink-0"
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
