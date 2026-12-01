interface ZScoreGaugeProps {
  value: number | null | undefined;
}

export function ZScoreGauge({ value }: ZScoreGaugeProps) {
  const valid =
    value !== null && value !== undefined && Number.isFinite(Number(value));
  const num = valid ? Number(value) : null;
  const clamped = num !== null ? Math.max(-3, Math.min(3, num)) : 0;
  const pct = ((clamped + 3) / 6) * 100;

  const status =
    num === null
      ? { label: "N/A", text: "text-zinc-500", dot: "bg-zinc-600" }
      : num <= -2
        ? { label: "Oversold", text: "text-rose-400", dot: "bg-rose-500" }
        : num >= 2
          ? { label: "Overbought", text: "text-amber-400", dot: "bg-amber-400" }
          : { label: "Normal", text: "text-zinc-300", dot: "bg-emerald-400" };

  return (
    <div className="rounded-lg border border-zinc-800/70 bg-[#18181B] px-3 py-2.5">
      <div className="flex items-center justify-between text-[11px] tabular-nums">
        <span className="text-zinc-400">Z-Score (30d)</span>
        <span className={`font-semibold ${status.text}`}>
          {num !== null ? num.toFixed(2) : "—"} · {status.label}
        </span>
      </div>

      <div className="relative mt-2.5 h-1.5 w-full rounded-full bg-zinc-800">
        <div
          className="absolute top-0 bottom-0 left-[16.67%] w-px bg-zinc-600"
          title="-2.0"
        />
        <div
          className="absolute top-0 bottom-0 left-1/2 w-px bg-zinc-600"
          title="0.0"
        />
        <div
          className="absolute top-0 bottom-0 left-[83.33%] w-px bg-zinc-600"
          title="+2.0"
        />
        {num !== null && (
          <div
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${status.dot} transition-all duration-150 ease-out`}
            style={{ left: `${pct}%` }}
          />
        )}
      </div>

      <div className="mt-1 flex justify-between text-[10px] tabular-nums text-zinc-500">
        <span>-3</span>
        <span>0</span>
        <span>+3</span>
      </div>
    </div>
  );
}

interface RiskSpectrumBarProps {
  level: number | null | undefined;
}

export function RiskSpectrumBar({ level }: RiskSpectrumBarProps) {
  const valid =
    level !== null &&
    level !== undefined &&
    Number.isFinite(Number(level)) &&
    Number(level) >= 1 &&
    Number(level) <= 8;
  const num = valid ? Math.round(Number(level)) : null;

  const activeColor =
    num === null
      ? "bg-zinc-700"
      : num <= 3
        ? "bg-emerald-500"
        : num <= 5
          ? "bg-amber-400"
          : "bg-rose-500";

  return (
    <div className="rounded-lg border border-zinc-800/70 bg-[#18181B] px-3 py-2.5">
      <div className="flex items-center justify-between text-[11px] tabular-nums">
        <span className="text-zinc-400">Risk Spectrum</span>
        <span className="font-semibold text-zinc-200">
          {num !== null ? `Level ${num} / 8` : "—"}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-8 gap-1">
        {Array.from({ length: 8 }, (_, idx) => {
          const step = idx + 1;
          const lit = num !== null && step <= num;
          return (
            <div
              key={step}
              className={`h-1.5 rounded-sm transition-colors duration-150 ${
                lit ? activeColor : "bg-zinc-800"
              }`}
            />
          );
        })}
      </div>

      <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
        <span>Low</span>
        <span>High</span>
      </div>
    </div>
  );
}
