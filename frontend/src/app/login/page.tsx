import Link from "next/link";
import { AmbientDataBackdrop } from "@/components/AmbientDataBackdrop";
import { AppFooter } from "@/components/AppFooter";
import { AuthForm } from "@/components/AuthForm";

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
    <div className="relative flex min-h-screen flex-col">
      <AmbientDataBackdrop />

      <header className="border-b border-zinc-800/80 bg-[#0B0D11]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-[#18181B]">
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 17l6-6 4 4 8-8" />
                <path d="M17 7h4v4" />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              Thai Funds Advisor
            </span>
          </Link>
          <span className="text-xs text-zinc-500">SEC Open Data v2</span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-6 py-12">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <section className="space-y-5 lg:col-span-6">
            <h1 className="text-balance text-3xl font-bold tracking-tight text-white">
              Minimalist Quant &amp; AI Terminal for Thai Mutual Funds
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Track up to 5 funds with official SEC Open Data NAV history,
              moving-average &amp; Z-Score signals, and concise daily briefs.
            </p>

            <ul className="space-y-2.5 border-t border-zinc-800/80 pt-5 text-xs text-zinc-300">
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>
                  SEC v2 Daily NAV, MA30 / MA90, 30d Z-Score &amp; 90d Drawdown
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Gemini Flash 3-line Thai AI Daily Briefs</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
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
