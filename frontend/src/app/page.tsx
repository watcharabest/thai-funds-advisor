import Link from "next/link";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <AmbientDataBackdrop />

      <header className="border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-6">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 sm:inline">
              SEC Thailand Open Data API v2
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-16">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Thai Funds Advisor
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
          Monitor Thai mutual funds with daily SEC NAV metrics (MA30, MA90,
          Z-Score, RSI, MACD, Bollinger %B), Daily Market Briefs, and LINE OA
          drop alerts.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            Open Dashboard
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-zinc-800 bg-[#18181B] px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            Sign In
          </Link>
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
