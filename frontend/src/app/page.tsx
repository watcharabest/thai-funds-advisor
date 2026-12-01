import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <h1 className="text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Thai Funds Advisor
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
        Monitor up to 5 Thai mutual funds with daily SEC NAV metrics (MA30,
        MA90, Z-Score), concise AI 3-line briefs, and LINE OA drop alerts.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/dashboard"
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          Open Dashboard
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          Sign In
        </Link>
      </div>
    </main>
  );
}
