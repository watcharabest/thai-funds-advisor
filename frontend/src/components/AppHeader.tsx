import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { APP_VERSION } from "@/lib/version";

interface AppHeaderProps {
  activeTab: "dashboard" | "config";
  latestNavDate?: string;
  isLinked: boolean;
  userEmail?: string | null;
}

export function AppHeader({
  activeTab,
  latestNavDate,
  isLinked,
  userEmail,
}: AppHeaderProps) {
  const subtitle = `${APP_VERSION} · ${
    latestNavDate ? `SEC NAV as of ${latestNavDate}` : "Watchlist Terminal"
  }`;

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/dashboard">
            <BrandLogo subtitle={subtitle} />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 p-0.5"
          >
            <Link
              href="/dashboard"
              className={`rounded-md px-2.5 py-1 text-xs transition-colors duration-150 ${
                activeTab === "dashboard"
                  ? "bg-zinc-100 font-semibold text-zinc-950"
                  : "font-medium text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Dashboard
            </Link>
            <Link
              href="/config"
              className={`rounded-md px-2.5 py-1 text-xs transition-colors duration-150 ${
                activeTab === "config"
                  ? "bg-zinc-100 font-semibold text-zinc-950"
                  : "font-medium text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Config
            </Link>
          </nav>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/config#line-oa"
            className={`hidden items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium transition-colors hover:border-zinc-700 sm:inline-flex ${
              isLinked ? "text-emerald-400" : "text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLinked ? "bg-emerald-500" : "bg-zinc-600"
              }`}
            />
            LINE {isLinked ? "Connected" : "Not linked"}
          </Link>
          {userEmail && (
            <span className="hidden max-w-[180px] truncate text-xs text-zinc-400 md:inline">
              {userEmail}
            </span>
          )}
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
