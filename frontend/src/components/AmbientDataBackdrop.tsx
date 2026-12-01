import type { WatchlistMood } from "@/lib/watchlistMood";

interface AmbientDataBackdropProps {
  curves?: number[][];
  labels?: string[];
  mood?: WatchlistMood;
}

const MOOD_BACKDROP: Record<
  WatchlistMood,
  { horizon: string; stroke1: string; stroke2: string }
> = {
  UPBEAT: {
    horizon: "rgba(16, 185, 129, 0.16)",
    stroke1: "#10B981",
    stroke2: "#059669",
  },
  STEADY: {
    horizon: "rgba(161, 161, 170, 0.09)",
    stroke1: "#52525B",
    stroke2: "#3F3F46",
  },
  PRESSURED: {
    horizon: "rgba(245, 158, 11, 0.14)",
    stroke1: "#F59E0B",
    stroke2: "#B45309",
  },
  "DEEP DIP": {
    horizon: "rgba(244, 63, 94, 0.16)",
    stroke1: "#F43F5E",
    stroke2: "#BE123C",
  },
};

const DEFAULT_CURVES: number[][] = [
  [78.2, 77.9, 78.4, 77.6, 76.8, 75.9, 74.8, 74.1, 73.57],
  [6.18, 6.12, 6.08, 6.01, 5.95, 5.88, 5.82, 5.74, 5.69],
];

const DEFAULT_LABELS: string[] = [
  "K-FEQ  NAV 73.5686  MA30 77.3879",
  "RKF4   NAV 5.6913   Z -2.15",
];

function toPolyline(values: number[], width: number, height: number): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height * 0.72) - height * 0.14;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function AmbientDataBackdrop({
  curves,
  labels,
  mood = "STEADY",
}: AmbientDataBackdropProps) {
  const activeCurves =
    curves && curves.some((c) => c.length >= 2)
      ? curves.filter((c) => c.length >= 2).slice(0, 3)
      : DEFAULT_CURVES;
  const activeLabels =
    labels && labels.length > 0 ? labels.slice(0, 3) : DEFAULT_LABELS;
  const tint = MOOD_BACKDROP[mood];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      <div
        className="tfa-horizon-breathe absolute inset-x-0 top-0 h-[520px] transition-all duration-700"
        style={{
          background: `radial-gradient(70% 100% at 50% 0%, ${tint.horizon}, transparent 75%)`,
        }}
      />
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="tfa-drift-slow absolute -inset-x-8 top-20 h-96 w-[calc(100%+4rem)] opacity-55"
      >
        {activeCurves[0] && (
          <>
            <polyline
              fill="none"
              stroke={tint.stroke1}
              strokeWidth="1.75"
              strokeOpacity="0.55"
              className="transition-colors duration-700"
              points={toPolyline(activeCurves[0], 1440, 420)}
            />
            <polyline
              fill="none"
              stroke={tint.stroke1}
              strokeWidth="2"
              strokeOpacity="0.75"
              strokeDasharray="18 222"
              className="tfa-line-flow transition-colors duration-700"
              points={toPolyline(activeCurves[0], 1440, 420)}
            />
          </>
        )}
        {activeCurves[1] && (
          <polyline
            fill="none"
            stroke={tint.stroke2}
            strokeWidth="1.35"
            strokeOpacity="0.45"
            className="transition-colors duration-700"
            points={toPolyline(activeCurves[1], 1440, 420)}
          />
        )}
        {activeCurves[2] && (
          <polyline
            fill="none"
            stroke={tint.stroke2}
            strokeWidth="1.1"
            strokeOpacity="0.3"
            className="transition-colors duration-700"
            points={toPolyline(activeCurves[2], 1440, 420)}
          />
        )}
      </svg>

      <div className="hidden justify-between px-8 pt-28 font-mono text-[11px] tracking-wider text-zinc-400 opacity-[0.05] lg:flex">
        <div className="space-y-3">
          {activeLabels.map((lbl, idx) => (
            <p key={idx}>{lbl}</p>
          ))}
        </div>
        <div className="space-y-3 text-right">
          <p>SEC THAILAND OPEN DATA API V2</p>
          <p>MA30 · MA90 · Z-SCORE · RSI</p>
        </div>
      </div>
    </div>
  );
}
