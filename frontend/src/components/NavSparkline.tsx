"use client";

import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { DcaTransaction, NavHistoryPoint } from "@/lib/types";

export type ChartTimeframe = "30D" | "60D" | "90D" | "ALL";
type Timeframe = ChartTimeframe;
type ChartMode = "price" | "bb" | "rsi" | "macd";

interface EnrichedPoint extends NavHistoryPoint {
  bbMid: number | null;
  bbUpper: number | null;
  bbLower: number | null;
  bbPctB: number | null;
}

interface NavSparklineProps {
  history: NavHistoryPoint[];
  dcaTransactions?: DcaTransaction[];
  globalTimeframe?: ChartTimeframe;
  globalTimeframeEpoch?: number;
}

const MODE_LABELS: { id: ChartMode; label: string }[] = [
  { id: "price", label: "Price + MA" },
  { id: "bb", label: "Bollinger" },
  { id: "rsi", label: "RSI (14)" },
  { id: "macd", label: "MACD" },
];

export function NavSparkline({
  history,
  dcaTransactions = [],
  globalTimeframe = "60D",
  globalTimeframeEpoch = 0,
}: NavSparklineProps) {
  const [mode, setMode] = useState<ChartMode>("price");
  const [timeframe, setTimeframe] = useState<Timeframe>(globalTimeframe);

  useEffect(() => {
    setTimeframe(globalTimeframe);
    setHoverIdx(null);
  }, [globalTimeframe, globalTimeframeEpoch]);
  const buyByDate = useMemo(() => {
    const map = new Map<string, DcaTransaction>();
    for (const tx of dcaTransactions) {
      map.set(tx.tx_date, tx);
    }
    return map;
  }, [dcaTransactions]);
  const [showMa90, setShowMa90] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const enriched = useMemo<EnrichedPoint[]>(() => {
    return history.map((pt, i) => {
      if (i < 19) {
        return {
          ...pt,
          bbMid: null,
          bbUpper: null,
          bbLower: null,
          bbPctB: pt.bb_pct_b,
        };
      }
      const win = history.slice(i - 19, i + 1);
      const mean = win.reduce((acc, item) => acc + item.nav_value, 0) / 20;
      const variance =
        win.reduce((acc, item) => acc + (item.nav_value - mean) ** 2, 0) / 20;
      const std = Math.sqrt(variance);
      const bbUpper = mean + 2 * std;
      const bbLower = mean - 2 * std;
      const bbPctB =
        pt.bb_pct_b !== null
          ? pt.bb_pct_b
          : std > 0
            ? ((pt.nav_value - bbLower) / (bbUpper - bbLower)) * 100
            : 50;
      return {
        ...pt,
        bbMid: mean,
        bbUpper,
        bbLower,
        bbPctB,
      };
    });
  }, [history]);

  const visible =
    timeframe === "30D"
      ? enriched.slice(-30)
      : timeframe === "60D"
        ? enriched.slice(-60)
        : timeframe === "90D"
          ? enriched.slice(-90)
          : enriched;

  if (visible.length < 2) {
    return (
      <div className="flex h-28 items-center justify-center rounded-lg border border-zinc-800/70 bg-[#18181B] text-xs text-zinc-500">
        Insufficient NAV history for chart
      </div>
    );
  }

  const hasMa90 = visible.some((pt) => pt.ma_90 !== null);
  const width = 320;
  const height = 96;
  const padX = 4;
  const padY = 8;

  const toX = (idx: number) =>
    padX + (idx / (visible.length - 1)) * (width - padX * 2);

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < visible.length
      ? hoverIdx
      : visible.length - 1;
  const activePt = visible[activeIdx];
  const activeX = toX(activeIdx);

  function handleMouseMove(e: MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(relX * (visible.length - 1)));
  }

  function handleKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setHoverIdx((prev) => Math.max(0, (prev ?? visible.length - 1) - 1));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setHoverIdx((prev) =>
        Math.min(visible.length - 1, (prev ?? visible.length - 1) + 1)
      );
    }
  }

  // Price + MA calculations
  const firstNav = visible[0].nav_value;
  const lastNav = visible[visible.length - 1].nav_value;
  const priceStroke =
    lastNav > firstNav ? "#10B981" : lastNav < firstNav ? "#F43F5E" : "#A1A1AA";
  const windowPct =
    firstNav > 0 ? ((activePt.nav_value - firstNav) / firstNav) * 100 : 0;

  // Render SVG body by mode
  const renderChartBody = () => {
    if (mode === "price") {
      const vals: number[] = [];
      for (const pt of visible) {
        vals.push(pt.nav_value);
        if (pt.ma_30 !== null) vals.push(pt.ma_30);
        if (showMa90 && pt.ma_90 !== null) vals.push(pt.ma_90);
      }
      const minVal = Math.min(...vals);
      const maxVal = Math.max(...vals);
      const span = maxVal - minVal || 1;
      const toY = (val: number) =>
        height - padY - ((val - minVal) / span) * (height - padY * 2);

      const navPoints = visible
        .map((pt, i) => `${toX(i).toFixed(1)},${toY(pt.nav_value).toFixed(1)}`)
        .join(" ");
      const ma30Points = visible
        .map((pt, i) =>
          pt.ma_30 !== null
            ? `${toX(i).toFixed(1)},${toY(pt.ma_30).toFixed(1)}`
            : null
        )
        .filter((p): p is string => p !== null)
        .join(" ");
      const ma90Points = showMa90
        ? visible
            .map((pt, i) =>
              pt.ma_90 !== null
                ? `${toX(i).toFixed(1)},${toY(pt.ma_90).toFixed(1)}`
                : null
            )
            .filter((p): p is string => p !== null)
            .join(" ")
        : "";

      return (
        <>
          {ma30Points && (
            <polyline
              fill="none"
              stroke="#52525B"
              strokeWidth="1"
              strokeDasharray="3 3"
              points={ma30Points}
            />
          )}
          {ma90Points && (
            <polyline
              fill="none"
              stroke="#71717A"
              strokeWidth="1"
              strokeDasharray="1.5 2.5"
              points={ma90Points}
            />
          )}
          <polyline
            fill="none"
            stroke={priceStroke}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={navPoints}
          />
          {visible.map((pt, i) =>
            buyByDate.has(pt.nav_date) ? (
              <circle
                key={`buy-${pt.nav_date}`}
                cx={toX(i)}
                cy={toY(pt.nav_value)}
                r="3.2"
                fill="#FAFAFA"
                stroke="#09090B"
                strokeWidth="1.2"
              />
            ) : null
          )}
          <circle
            cx={activeX}
            cy={toY(activePt.nav_value)}
            r="3"
            fill={priceStroke}
          />
        </>
      );
    }

    if (mode === "bb") {
      const vals: number[] = [];
      for (const pt of visible) {
        vals.push(pt.nav_value);
        if (pt.bbUpper !== null) vals.push(pt.bbUpper);
        if (pt.bbLower !== null) vals.push(pt.bbLower);
      }
      const minVal = Math.min(...vals);
      const maxVal = Math.max(...vals);
      const span = maxVal - minVal || 1;
      const toY = (val: number) =>
        height - padY - ((val - minVal) / span) * (height - padY * 2);

      const bandIndices = visible
        .map((pt, i) => (pt.bbUpper !== null && pt.bbLower !== null ? i : -1))
        .filter((i) => i >= 0);

      const upperCoords = bandIndices.map(
        (i) => `${toX(i).toFixed(1)},${toY(visible[i].bbUpper!).toFixed(1)}`
      );
      const lowerCoordsRev = [...bandIndices]
        .reverse()
        .map(
          (i) => `${toX(i).toFixed(1)},${toY(visible[i].bbLower!).toFixed(1)}`
        );
      const polygonPoints =
        bandIndices.length >= 2
          ? [...upperCoords, ...lowerCoordsRev].join(" ")
          : "";

      const upperPoints = upperCoords.join(" ");
      const lowerPoints = bandIndices
        .map(
          (i) => `${toX(i).toFixed(1)},${toY(visible[i].bbLower!).toFixed(1)}`
        )
        .join(" ");
      const midPoints = bandIndices
        .map((i) => `${toX(i).toFixed(1)},${toY(visible[i].bbMid!).toFixed(1)}`)
        .join(" ");
      const navPoints = visible
        .map((pt, i) => `${toX(i).toFixed(1)},${toY(pt.nav_value).toFixed(1)}`)
        .join(" ");

      return (
        <>
          {polygonPoints && (
            <polygon
              points={polygonPoints}
              fill="rgba(161, 161, 170, 0.08)"
            />
          )}
          {upperPoints && (
            <polyline
              fill="none"
              stroke="#52525B"
              strokeWidth="1"
              strokeDasharray="2 2"
              points={upperPoints}
            />
          )}
          {midPoints && (
            <polyline
              fill="none"
              stroke="#71717A"
              strokeWidth="1"
              strokeDasharray="3 3"
              points={midPoints}
            />
          )}
          {lowerPoints && (
            <polyline
              fill="none"
              stroke="#52525B"
              strokeWidth="1"
              strokeDasharray="2 2"
              points={lowerPoints}
            />
          )}
          <polyline
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={navPoints}
          />
          {visible.map((pt, i) =>
            pt.bbLower !== null && pt.nav_value < pt.bbLower ? (
              <circle
                key={pt.nav_date}
                cx={toX(i)}
                cy={toY(pt.nav_value)}
                r="2.2"
                fill="#F43F5E"
              />
            ) : null
          )}
          <circle
            cx={activeX}
            cy={toY(activePt.nav_value)}
            r="3"
            fill={
              activePt.bbLower !== null && activePt.nav_value < activePt.bbLower
                ? "#F43F5E"
                : "#E4E4E7"
            }
          />
        </>
      );
    }

    if (mode === "rsi") {
      const rsiPoints = visible
        .map((pt, i) => ({ i, val: pt.rsi_14 }))
        .filter((item): item is { i: number; val: number } => item.val !== null);

      if (rsiPoints.length < 2) {
        return (
          <text
            x={width / 2}
            y={height / 2 + 3}
            textAnchor="middle"
            fill="#71717A"
            fontSize="10"
          >
            Insufficient RSI history
          </text>
        );
      }

      const toY = (val: number) =>
        height - padY - (Math.max(0, Math.min(100, val)) / 100) * (height - padY * 2);

      const y70 = toY(70);
      const y30 = toY(30);
      const poly = rsiPoints
        .map((p) => `${toX(p.i).toFixed(1)},${toY(p.val).toFixed(1)}`)
        .join(" ");

      const activeRsi = activePt.rsi_14;
      const dotColor =
        activeRsi !== null && activeRsi < 30
          ? "#F43F5E"
          : activeRsi !== null && activeRsi > 70
            ? "#F59E0B"
            : "#E4E4E7";

      return (
        <>
          <line
            x1={padX}
            y1={y70}
            x2={width - padX}
            y2={y70}
            stroke="#F59E0B"
            strokeOpacity="0.35"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          <text
            x={width - padX - 2}
            y={y70 - 2}
            textAnchor="end"
            fill="#F59E0B"
            fillOpacity="0.65"
            fontSize="8"
          >
            70
          </text>
          <line
            x1={padX}
            y1={y30}
            x2={width - padX}
            y2={y30}
            stroke="#F43F5E"
            strokeOpacity="0.35"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          <text
            x={width - padX - 2}
            y={y30 + 8}
            textAnchor="end"
            fill="#F43F5E"
            fillOpacity="0.65"
            fontSize="8"
          >
            30
          </text>
          <polyline
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={poly}
          />
          {activeRsi !== null && (
            <circle cx={activeX} cy={toY(activeRsi)} r="3" fill={dotColor} />
          )}
        </>
      );
    }

    // mode === "macd"
    const macdValid = visible.filter((pt) => pt.macd_line !== null);
    if (macdValid.length < 2) {
      return (
        <text
          x={width / 2}
          y={height / 2 + 3}
          textAnchor="middle"
          fill="#71717A"
          fontSize="10"
        >
          Insufficient MACD history
        </text>
      );
    }

    let maxAbs = 0.0001;
    for (const pt of visible) {
      if (pt.macd_line !== null) maxAbs = Math.max(maxAbs, Math.abs(pt.macd_line));
      if (pt.macd_signal !== null)
        maxAbs = Math.max(maxAbs, Math.abs(pt.macd_signal));
      if (pt.macd_histogram !== null)
        maxAbs = Math.max(maxAbs, Math.abs(pt.macd_histogram));
    }

    const midY = height / 2;
    const halfSpan = height / 2 - padY;
    const toY = (val: number) => midY - (val / maxAbs) * halfSpan;
    const barW = Math.max(1.5, ((width - padX * 2) / visible.length) * 0.55);

    const macdPoly = visible
      .map((pt, i) =>
        pt.macd_line !== null
          ? `${toX(i).toFixed(1)},${toY(pt.macd_line).toFixed(1)}`
          : null
      )
      .filter((p): p is string => p !== null)
      .join(" ");

    const signalPoly = visible
      .map((pt, i) =>
        pt.macd_signal !== null
          ? `${toX(i).toFixed(1)},${toY(pt.macd_signal).toFixed(1)}`
          : null
      )
      .filter((p): p is string => p !== null)
      .join(" ");

    return (
      <>
        <line
          x1={padX}
          y1={midY}
          x2={width - padX}
          y2={midY}
          stroke="#3F3F46"
          strokeWidth="1"
        />
        {visible.map((pt, i) => {
          if (pt.macd_histogram === null) return null;
          const yVal = toY(pt.macd_histogram);
          const barTop = Math.min(midY, yVal);
          const barH = Math.max(1, Math.abs(yVal - midY));
          return (
            <rect
              key={pt.nav_date}
              x={toX(i) - barW / 2}
              y={barTop}
              width={barW}
              height={barH}
              fill={pt.macd_histogram >= 0 ? "#10B981" : "#F43F5E"}
              fillOpacity="0.55"
            />
          );
        })}
        {signalPoly && (
          <polyline
            fill="none"
            stroke="#71717A"
            strokeWidth="1.2"
            points={signalPoly}
          />
        )}
        {macdPoly && (
          <polyline
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={macdPoly}
          />
        )}
        {activePt.macd_line !== null && (
          <circle
            cx={activeX}
            cy={toY(activePt.macd_line)}
            r="3"
            fill="#E4E4E7"
          />
        )}
      </>
    );
  };

  return (
    <div className="rounded-lg border border-zinc-800/70 bg-[#18181B] px-3 py-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950/70 p-0.5"
          role="tablist"
          aria-label="Chart analysis mode"
        >
          {MODE_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              onClick={() => setMode(item.id)}
              className={`rounded px-2 py-0.5 text-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 ${
                mode === item.id
                  ? "bg-zinc-100 font-semibold text-zinc-950"
                  : "font-medium text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {(["30D", "60D", "90D", "ALL"] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => {
                setTimeframe(tf);
                setHoverIdx(null);
              }}
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors duration-150 ${
                timeframe === tf
                  ? "bg-zinc-700 text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {tf}
            </button>
          ))}
          {mode === "price" && hasMa90 && (
            <button
              type="button"
              onClick={() => setShowMa90((prev) => !prev)}
              className={`ml-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors duration-150 ${
                showMa90
                  ? "border-zinc-500 bg-zinc-800 text-zinc-200"
                  : "border-zinc-800 text-zinc-500 hover:text-zinc-300"
              }`}
            >
              MA90
            </button>
          )}
        </div>
      </div>

      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
        <span className="text-zinc-400">{activePt.nav_date}</span>

        {mode === "price" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <strong className="font-semibold text-white">
              {activePt.nav_value.toFixed(4)}
            </strong>
            <span
              className={
                windowPct > 0
                  ? "text-emerald-400"
                  : windowPct < 0
                    ? "text-rose-400"
                    : "text-zinc-400"
              }
            >
              {windowPct > 0 ? "+" : ""}
              {windowPct.toFixed(2)}%
            </span>
            {activePt.ma_30 !== null && (
              <span className="text-zinc-400">
                MA30 <span className="text-zinc-200">{activePt.ma_30.toFixed(4)}</span>
              </span>
            )}
            {showMa90 && activePt.ma_90 !== null && (
              <span className="text-zinc-400">
                MA90 <span className="text-zinc-200">{activePt.ma_90.toFixed(4)}</span>
              </span>
            )}
            {buyByDate.get(activePt.nav_date) && (
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-200">
                Buy ฿{Number(buyByDate.get(activePt.nav_date)!.amount_thb).toLocaleString()} @{" "}
                {Number(buyByDate.get(activePt.nav_date)!.nav_price).toFixed(4)}
              </span>
            )}
          </div>
        )}

        {mode === "bb" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <strong className="font-semibold text-white">
              {activePt.nav_value.toFixed(4)}
            </strong>
            <span className="text-zinc-400">
              U{" "}
              <span className="text-zinc-200">
                {activePt.bbUpper !== null ? activePt.bbUpper.toFixed(4) : "—"}
              </span>
            </span>
            <span className="text-zinc-400">
              L{" "}
              <span className="text-zinc-200">
                {activePt.bbLower !== null ? activePt.bbLower.toFixed(4) : "—"}
              </span>
            </span>
            <span
              className={
                activePt.bbPctB !== null && activePt.bbPctB < 0
                  ? "text-rose-400"
                  : activePt.bbPctB !== null && activePt.bbPctB > 100
                    ? "text-amber-400"
                    : "text-zinc-300"
              }
            >
              %B {activePt.bbPctB !== null ? `${activePt.bbPctB.toFixed(0)}%` : "—"}
            </span>
          </div>
        )}

        {mode === "rsi" && (
          <div className="flex items-center gap-2.5">
            <span className="text-zinc-400">
              RSI(14){" "}
              <strong className="font-semibold text-white">
                {activePt.rsi_14 !== null ? activePt.rsi_14.toFixed(1) : "—"}
              </strong>
            </span>
            {activePt.rsi_14 !== null && (
              <span
                className={
                  activePt.rsi_14 < 30
                    ? "text-rose-400"
                    : activePt.rsi_14 > 70
                      ? "text-amber-400"
                      : "text-zinc-400"
                }
              >
                {activePt.rsi_14 < 30
                  ? "Oversold"
                  : activePt.rsi_14 > 70
                    ? "Overbought"
                    : "Neutral"}
              </span>
            )}
          </div>
        )}

        {mode === "macd" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-zinc-400">
              MACD{" "}
              <span className="text-zinc-200">
                {activePt.macd_line !== null
                  ? activePt.macd_line.toFixed(4)
                  : "—"}
              </span>
            </span>
            <span className="text-zinc-400">
              Sig{" "}
              <span className="text-zinc-200">
                {activePt.macd_signal !== null
                  ? activePt.macd_signal.toFixed(4)
                  : "—"}
              </span>
            </span>
            <span
              className={
                activePt.macd_histogram !== null && activePt.macd_histogram > 0
                  ? "text-emerald-400"
                  : activePt.macd_histogram !== null &&
                      activePt.macd_histogram < 0
                    ? "text-rose-400"
                    : "text-zinc-400"
              }
            >
              Hist{" "}
              {activePt.macd_histogram !== null
                ? `${activePt.macd_histogram > 0 ? "+" : ""}${activePt.macd_histogram.toFixed(4)}`
                : "—"}
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="h-24 w-full cursor-crosshair select-none outline-none focus-visible:ring-1 focus-visible:ring-zinc-400"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label={`NAV ${mode} analysis chart`}
      >
        {renderChartBody()}
        {hoverIdx !== null && (
          <line
            x1={activeX}
            y1={0}
            x2={activeX}
            y2={height}
            stroke="#3F3F46"
            strokeWidth="1"
          />
        )}
      </svg>
    </div>
  );
}
