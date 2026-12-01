interface BrandLogoProps {
  subtitle?: string;
  size?: "sm" | "md";
}

export function BrandLogo({ subtitle, size = "md" }: BrandLogoProps) {
  const boxSize = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const iconSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex ${boxSize} items-center justify-center rounded-lg border border-zinc-700 bg-[#18181B]`}
      >
        <svg
          aria-hidden="true"
          className={`${iconSize} text-zinc-100`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M17 7h4v4" />
        </svg>
      </div>
      <div>
        <span className="block text-sm font-semibold tracking-tight text-white">
          Thai Funds Advisor
        </span>
        {subtitle && (
          <p className="text-[11px] tabular-nums text-zinc-400">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
