"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { generateLinkCode } from "@/lib/link-code";
import type { LineLinkCode } from "@/lib/types";

interface LineLinkPanelProps {
  userId: string;
  initialLineUserId: string | null;
  initialCode: LineLinkCode | null;
}

export function LineLinkPanel({
  userId,
  initialLineUserId,
  initialCode,
}: LineLinkPanelProps) {
  const router = useRouter();
  const [activeCode, setActiveCode] = useState<LineLinkCode | null>(initialCode);
  const [expiryLabel, setExpiryLabel] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLinked = Boolean(initialLineUserId);

  useEffect(() => {
    if (isLinked) {
      setActiveCode(null);
      return;
    }
    if (!activeCode) {
      setExpiryLabel("");
      return;
    }
    const expMs = new Date(activeCode.expires_at).getTime();
    if (expMs <= Date.now()) {
      setActiveCode(null);
      setExpiryLabel("");
      return;
    }
    setExpiryLabel(
      new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(activeCode.expires_at))
    );
  }, [activeCode, isLinked]);

  async function handleGenerateCode() {
    setLoading(true);
    setError(null);
    setCopied(false);

    const supabase = createClient();
    const code = generateLinkCode();
    const { data, error: insertError } = await supabase
      .from("line_link_codes")
      .insert({ code, user_id: userId })
      .select("code, expires_at, used_at")
      .single();

    setLoading(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }

    setActiveCode(data as LineLinkCode);
    router.refresh();
  }

  async function handleCopy() {
    if (!activeCode) return;
    setError(null);
    try {
      await navigator.clipboard.writeText(activeCode.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Please select and copy the code.");
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            LINE OA Connection
          </h2>
          <p className="text-xs text-slate-400">
            Receive daily AI briefs &amp; drop alerts directly on LINE.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium ${
              isLinked ? "text-emerald-400" : "text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLinked ? "bg-emerald-500" : "bg-zinc-600"
              }`}
            />
            {isLinked ? "Connected" : "Not linked"}
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              router.refresh();
              window.setTimeout(() => setRefreshing(false), 900);
            }}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {!isLinked && (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={handleGenerateCode}
            disabled={loading}
            className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:opacity-50"
          >
            {loading ? "Generating…" : "Generate Link Code"}
          </button>

          {activeCode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5">
              <div className="min-w-0">
                <p
                  translate="no"
                  className="font-mono text-sm font-bold tracking-wider text-zinc-100"
                >
                  {activeCode.code}
                </p>
                <p className="text-xs text-slate-400">
                  Send this code to our LINE OA within 15 minutes
                  {expiryLabel ? ` (expires ${expiryLabel})` : ""}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="rounded-md border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
              >
                {copied ? "Copied!" : "Copy Code"}
              </button>
            </div>
          )}

          <div aria-live="polite">
            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
