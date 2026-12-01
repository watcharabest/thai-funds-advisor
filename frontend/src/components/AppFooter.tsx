import Link from "next/link";

export function AppFooter() {
  return (
    <footer className="mt-auto border-t border-zinc-800/80 bg-[#0B0D11]/90">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="text-zinc-400">
            Thai Funds Advisor · Data source: SEC Thailand Open Data API v2
          </p>
          <p>ข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <nav aria-label="Footer navigation" className="flex items-center gap-3">
            <Link href="/" className="transition-colors hover:text-zinc-300">
              Home
            </Link>
            <Link
              href="/dashboard"
              className="transition-colors hover:text-zinc-300"
            >
              Dashboard
            </Link>
            <Link
              href="/login"
              className="transition-colors hover:text-zinc-300"
            >
              Sign In
            </Link>
          </nav>
          <span className="hidden h-3 w-px bg-zinc-800 sm:inline-block" />
          <span className="text-[11px] text-zinc-500">
            SEC v2 · Gemini Flash · LINE OA
          </span>
        </div>
      </div>
    </footer>
  );
}
