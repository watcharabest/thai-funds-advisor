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
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-7">
            <Link href="/dashboard" className="min-w-0">
              <BrandLogo subtitle={subtitle} />
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-6 sm:flex"
            >
              <Link
                href="/dashboard"
                className={`border-b-2 pb-1 text-xs font-medium transition-colors duration-150 ${
                  activeTab === "dashboard"
                    ? "border-zinc-100 text-zinc-100"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Dashboard
              </Link>
              <Link
                href="/config"
                className={`border-b-2 pb-1 text-xs font-medium transition-colors duration-150 ${
                  activeTab === "config"
                    ? "border-zinc-100 text-zinc-100"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Config
              </Link>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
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
                className="rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 sm:px-3"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Mobile iOS-style Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-zinc-800 bg-zinc-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        <Link
          href="/dashboard"
          className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2 text-[10px] font-medium transition-colors ${
            activeTab === "dashboard"
              ? "border-zinc-100 text-zinc-100"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
          }`}
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path d="M3 17l6-6 4 4 8-8" />
            <path d="M17 7h4v4" />
          </svg>
          <span>Dashboard</span>
        </Link>
        <Link
          href="/config"
          className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2 text-[10px] font-medium transition-colors ${
            activeTab === "config"
              ? "border-zinc-100 text-zinc-100"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
          }`}
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>Config</span>
        </Link>
      </nav>
    </>
  );
}
