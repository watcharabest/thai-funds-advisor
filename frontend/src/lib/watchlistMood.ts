import type { WatchlistItem } from "@/lib/types";

export type WatchlistMood = "UPBEAT" | "STEADY" | "PRESSURED" | "DEEP DIP";

export interface WatchlistMoodSummary {
  mood: WatchlistMood;
  dotColor: string;
  labelColor: string;
  summary: string;
  avgDailyPct: number | null;
  avgZScore: number | null;
  upCount: number;
  flatCount: number;
  downCount: number;
  oversoldCount: number;
  dailyCount: number;
  zCount: number;
}

export function computeWatchlistMood(
  items: WatchlistItem[]
): WatchlistMoodSummary {
  const dailyVals = items
    .map((i) => i.latestNav?.daily_pct_change)
    .filter((v): v is number => v !== null && v !== undefined)
    .map(Number);

  const zVals = items
    .map((i) => i.latestNav?.z_score)
    .filter((v): v is number => v !== null && v !== undefined)
    .map(Number);

  const avgDailyPct =
    dailyVals.length > 0
      ? dailyVals.reduce((sum, v) => sum + v, 0) / dailyVals.length
      : null;

  const avgZScore =
    zVals.length > 0 ? zVals.reduce((sum, v) => sum + v, 0) / zVals.length : null;

  const upCount = dailyVals.filter((v) => v > 0.05).length;
  const downCount = dailyVals.filter((v) => v < -0.05).length;
  const flatCount = dailyVals.length - upCount - downCount;
  const oversoldCount = zVals.filter((z) => z <= -1.5).length;

  let mood: WatchlistMood = "STEADY";
  let dotColor = "#E4E4E7";
  let labelColor = "text-zinc-100";
  let summary = "Watchlist trading near 30d MA baseline";

  if (
    (avgZScore !== null && avgZScore <= -1.5) ||
    (zVals.length > 0 && oversoldCount >= Math.ceil(zVals.length / 2))
  ) {
    mood = "DEEP DIP";
    dotColor = "#F43F5E";
    labelColor = "text-rose-400";
    summary =
      oversoldCount > 0
        ? `${oversoldCount} of ${zVals.length} funds in deep oversold zone`
        : "Avg Z-Score deeply below 30d baseline";
  } else if (
    (avgDailyPct !== null && avgDailyPct <= -0.3) ||
    (avgZScore !== null && avgZScore <= -0.8)
  ) {
    mood = "PRESSURED";
    dotColor = "#F59E0B";
    labelColor = "text-amber-400";
    summary = `${downCount} of ${dailyVals.length} funds lower; below 30d trend`;
  } else if (
    (avgDailyPct !== null && avgDailyPct >= 0.3) ||
    (avgZScore !== null && avgZScore >= 0.5)
  ) {
    mood = "UPBEAT";
    dotColor = "#10B981";
    labelColor = "text-emerald-400";
    summary = `${upCount} of ${dailyVals.length} funds advancing on positive trend`;
  }

  return {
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
    dailyCount: dailyVals.length,
    zCount: zVals.length,
  };
}
