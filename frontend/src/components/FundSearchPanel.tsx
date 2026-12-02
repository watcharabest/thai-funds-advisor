"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { FundMaster, UserFund } from "@/lib/types";

const QUICK_PICKS = ["K-FEQ", "RKF4", "SCBSET50FUND", "K-USA", "KFGDIV"];
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "")
).replace(/\/+$/, "");

interface FundSearchPanelProps {
  userId: string;
  watchedCodes: string[];
  watchedCount: number;
  watchlistLimit: number;
  onOptimisticAdd?: (
    fund: FundMaster,
    userFund: UserFund,
    isSyncing: boolean
  ) => void;
  onSyncStage?: (fundCode: string, stage: 1 | 2 | 3) => void;
}

function buildSearchCandidates(rawTerm: string): string[] {
  const sanitized = rawTerm.replace(/[%,\\"]/g, "").trim();
  if (!sanitized) return [];

  const withoutClass = sanitized
    .replace(/-(?:A|D|R|E|I|P|C|ACC|INC|DIV)(?:\([A-Z0-9]+\))?$/i, "")
    .replace(/\([A-Z0-9]+\)$/i, "")
    .trim();

  const compact = withoutClass.replace(/[-\s()]/g, "");
  const candidates = [sanitized, withoutClass];
  if (/^[A-Za-z0-9]{3,}$/.test(compact)) {
    candidates.push(compact);
  }

  return Array.from(new Set(candidates.filter((c) => c.length >= 2)));
}

export function FundSearchPanel({
  userId,
  watchedCodes,
  watchedCount,
  watchlistLimit,
  onOptimisticAdd,
  onSyncStage,
}: FundSearchPanelProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FundMaster[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [syncingCode, setSyncingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
    };
  }, []);

  const watchedSet = new Set(watchedCodes);
  const atLimit = watchedCount >= watchlistLimit;

  async function runSearch(rawTerm: string) {
    const candidates = buildSearchCandidates(rawTerm);
    if (candidates.length === 0) {
      setResults([]);
      setHasSearched(false);
      return;
    }
    setSearching(true);
    setError(null);
    const supabase = createClient();
    const orClauses = candidates
      .flatMap((term) => {
        const pattern = `"%${term}%"`;
        return [
          `fund_code.ilike.${pattern}`,
          `fund_name.ilike.${pattern}`,
          `fund_name_th.ilike.${pattern}`,
        ];
      })
      .join(",");
    const { data, error: searchError } = await supabase
      .from("funds_master")
      .select("fund_code, fund_name, fund_name_th, sec_proj_id")
      .or(orClauses)
      .limit(15);

    setSearching(false);
    setHasSearched(true);
    if (searchError) {
      setError(searchError.message);
      return;
    }
    setResults((data ?? []) as FundMaster[]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runSearch(query);
  }

  async function handleAdd(fund: FundMaster) {
    const fundCode = fund.fund_code;
    setBusyCode(fundCode);
    setError(null);
    const supabase = createClient();
    const { data: insertedRow, error: insertError } = await supabase
      .from("user_funds")
      .insert({ user_id: userId, fund_code: fundCode })
      .select(
        "id, user_id, fund_code, alert_nav_drop_pct, is_active, created_at, units, avg_cost, first_buy_date, monthly_dca_thb"
      )
      .single();

    setBusyCode(null);
    if (insertError || !insertedRow) {
      setError(insertError?.message ?? "Failed to add fund.");
      return;
    }

    onOptimisticAdd?.(fund, insertedRow as UserFund, Boolean(API_BASE));
    router.refresh();

    if (API_BASE) {
      try {
        onSyncStage?.(fundCode, 2);
        const res = await fetch(
          `${API_BASE}/api/funds/${encodeURIComponent(fundCode)}/sync`,
          { method: "POST" }
        );
        if (res.ok) {
          const payload = (await res.json()) as { queued?: boolean };
          if (payload.queued) {
            setSyncingCode(fundCode);
            const t1 = window.setTimeout(() => {
              onSyncStage?.(fundCode, 3);
              router.refresh();
            }, 6000);
            const t2 = window.setTimeout(() => {
              setSyncingCode((curr) => (curr === fundCode ? null : curr));
              router.refresh();
            }, 14000);
            timersRef.current.push(t1, t2);
          }
        }
      } catch {
        // Non-blocking: daily cron also backfills if backend is unreachable
      }
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">
          Add Fund to Watchlist
        </h2>
        <span className="tabular-nums rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
          {watchedCount} / {watchlistLimit}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <label htmlFor="fund-search" className="sr-only">
          Search funds
        </label>
        <input
          id="fund-search"
          name="fund_search"
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search code, Thai, or English name…"
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-[#18181B] px-3 py-1.5 text-xs text-white outline-none transition-colors focus-visible:border-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400/40"
        />
        <button
          type="submit"
          disabled={searching}
          className="shrink-0 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:opacity-50"
        >
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {QUICK_PICKS.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => {
              setQuery(code);
              void runSearch(code);
            }}
            className="rounded-md border border-zinc-800 bg-[#18181B] px-2 py-0.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
          >
            {code}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {syncingCode && (
          <p className="mt-3 text-xs text-zinc-400">
            Syncing NAV data for <span className="font-mono text-zinc-200">{syncingCode}</span>…
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-md bg-rose-950/60 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
      </div>

      {hasSearched && results.length === 0 && !searching && (
        <p className="mt-3 text-xs text-zinc-400">
          No matching funds found in catalog.
        </p>
      )}

      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-[#18181B]">
          {results.map((fund) => {
            const alreadyAdded = watchedSet.has(fund.fund_code);
            return (
              <li
                key={fund.fund_code}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p translate="no" className="font-semibold text-white">
                    {fund.fund_code}
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    {fund.fund_name}
                  </p>
                  {fund.fund_name_th && fund.fund_name_th !== fund.fund_name && (
                    <p className="truncate text-[10px] text-zinc-500">
                      {fund.fund_name_th}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={
                    alreadyAdded || atLimit || busyCode === fund.fund_code
                  }
                  onClick={() => handleAdd(fund)}
                  className="shrink-0 rounded-md bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
                >
                  {busyCode === fund.fund_code
                    ? "Adding…"
                    : alreadyAdded
                      ? "Added"
                      : atLimit
                        ? `Limit ${watchlistLimit}`
                        : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
