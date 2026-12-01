interface TechnicalIndicatorsPanelProps {
  rsi14: number | null | undefined;
  macdLine: number | null | undefined;
  macdSignal: number | null | undefined;
  macdHistogram: number | null | undefined;
  bbPctB: number | null | undefined;
}

function fmt(val: unknown, digits = 2): string {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(digits) : "—";
}

export function TechnicalIndicatorsPanel({
  rsi14,
  macdLine,
  macdSignal,
  macdHistogram,
  bbPctB,
}: TechnicalIndicatorsPanelProps) {
  const rsiValid =
    rsi14 !== null && rsi14 !== undefined && Number.isFinite(Number(rsi14));
  const rsiNum = rsiValid ? Math.max(0, Math.min(100, Number(rsi14))) : null;
  const rsiRegime =
    rsiNum === null
      ? { label: "—", color: "text-zinc-500", dot: "bg-zinc-600" }
      : rsiNum < 30
        ? { label: "Oversold", color: "text-rose-400", dot: "bg-rose-500" }
        : rsiNum > 70
          ? { label: "Overbought", color: "text-amber-400", dot: "bg-amber-400" }
          : { label: "Neutral", color: "text-zinc-300", dot: "bg-zinc-300" };

  const histValid =
    macdHistogram !== null &&
    macdHistogram !== undefined &&
    Number.isFinite(Number(macdHistogram));
  const histNum = histValid ? Number(macdHistogram) : null;
  const macdRegime =
    histNum === null
      ? { label: "—", color: "text-zinc-500" }
      : histNum > 0
        ? { label: "Bullish", color: "text-emerald-400" }
        : histNum < 0
          ? { label: "Bearish", color: "text-rose-400" }
          : { label: "Flat", color: "text-zinc-300" };

  const bbValid =
    bbPctB !== null && bbPctB !== undefined && Number.isFinite(Number(bbPctB));
  const bbNum = bbValid ? Number(bbPctB) : null;
  const bbRegime =
    bbNum === null
      ? { label: "—", color: "text-zinc-500" }
      : bbNum < 0
        ? { label: "Below Lower", color: "text-rose-400" }
        : bbNum > 100
          ? { label: "Above Upper", color: "text-amber-400" }
          : { label: "Inside Band", color: "text-zinc-300" };

  return (
    <div className="space-y-3 py-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Technical Indicators
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-zinc-400">RSI (14)</span>
            <span className={`font-semibold ${rsiRegime.color}`}>
              {rsiNum !== null ? rsiNum.toFixed(2) : "—"} · {rsiRegime.label}
            </span>
          </div>
          <div className="relative mt-2 h-1.5 w-full rounded-full bg-zinc-800">
            <div
              className="absolute top-0 bottom-0 left-[30%] w-px bg-zinc-600"
              title="30"
            />
            <div
              className="absolute top-0 bottom-0 left-[70%] w-px bg-zinc-600"
              title="70"
            />
            {rsiNum !== null && (
              <div
                className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${rsiRegime.dot}`}
                style={{ left: `${rsiNum}%` }}
              />
            )}
          </div>
        </div>

        <div className="tabular-nums">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">MACD (12,26,9)</span>
            <span className={`font-semibold ${macdRegime.color}`}>
              {macdRegime.label}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-zinc-200">
            {fmt(macdLine, 4)}{" "}
            <span className="text-zinc-500">/ {fmt(macdSignal, 4)}</span>
          </p>
        </div>

        <div className="tabular-nums">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">Bollinger %B (20d)</span>
            <span className={`font-semibold ${bbRegime.color}`}>
              {bbRegime.label}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-zinc-200">
            {bbNum !== null ? `${bbNum.toFixed(1)}%` : "—"}
          </p>
        </div>
      </div>
    </div>
  );
}
