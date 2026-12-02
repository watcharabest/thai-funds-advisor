import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { NavLinks } from "@/components/NavLinks";
import { SignOutButton } from "@/components/SignOutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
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

            <NavLinks activeTab={activeTab} variant="desktop" />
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
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>

      <NavLinks activeTab={activeTab} variant="mobile" />
    </>
  );
}
