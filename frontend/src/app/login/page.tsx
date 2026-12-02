import Link from "next/link";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { AuthForm } from "@/components/AuthForm";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const initialError = error
    ? error === "oauth_callback_failed" || error === "missing_oauth_code"
      ? "OAuth sign-in failed or was cancelled. Please try again."
      : error.slice(0, 200)
    : null;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <AmbientDataBackdrop />

      <header className="border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Link href="/">
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 sm:inline">
              SEC Thailand Open Data API v2
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-6 py-12">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <section className="space-y-5 lg:col-span-6">
            <h1 className="text-balance text-3xl font-bold tracking-tight text-white">
              Minimalist Quant Terminal for Thai Mutual Funds
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Track your watchlist with official SEC Open Data NAV history,
              moving-average &amp; Z-Score signals, and concise daily briefs.
            </p>

            <ul className="space-y-2.5 border-t border-zinc-800/80 pt-5 text-xs text-zinc-300">
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                <span>
                  SEC v2 Daily NAV, MA30 / MA90, 30d Z-Score &amp; 90d Drawdown
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                <span>Daily Market Briefs &amp; Technical Confluence</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                <span>Instant LINE OA Drop Alerts &amp; Interactive Flex Cards</span>
              </li>
            </ul>
          </section>

          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            <AuthForm initialError={initialError} />
          </div>
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
