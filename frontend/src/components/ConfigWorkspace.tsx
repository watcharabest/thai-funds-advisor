"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  applyDcaBuy,
  applyDcaDelete,
  resolveSetPosition,
  validateUpdateResult,
} from "@/lib/portfolioMath.mjs";
import { LineLinkPanel } from "@/components/LineLinkPanel";
import type { DcaTransaction, LineLinkCode, WatchlistItem } from "@/lib/types";

interface ConfigWorkspaceProps {
  userId: string;
  initialItems: WatchlistItem[];
  lineUserId: string | null;
  initialCode: LineLinkCode | null;
}

function fmtThb(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ConfigWorkspace({
  userId,
  initialItems,
  lineUserId,
  initialCode,
}: ConfigWorkspaceProps) {
  const router = useRouter();
  const [items, setItems] = useState<WatchlistItem[]>(initialItems);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);
  const [activeDrawer, setActiveDrawer] = useState<{
    fundCode: string;
    mode: "position" | "dca";
  } | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Set Position form state
  const [posUnits, setPosUnits] = useState("");
  const [posAvgCost, setPosAvgCost] = useState("");
  const [posTotalCost, setPosTotalCost] = useState("");
  const [posFirstBuy, setPosFirstBuy] = useState("");
  const [posMonthlyDca, setPosMonthlyDca] = useState("");

  // + DCA form state
  const [dcaAmount, setDcaAmount] = useState("");
  const [dcaNav, setDcaNav] = useState("");
  const [dcaDate, setDcaDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [dcaNote, setDcaNote] = useState("");

  // Alert thresholds
  const [thresholds, setThresholds] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialItems.map((i) => [
        i.userFund.id,
        i.userFund.alert_nav_drop_pct !== null
          ? String(i.userFund.alert_nav_drop_pct)
          : "",
      ])
    )
  );

  function openPositionDrawer(item: WatchlistItem) {
    const u = Number(item.userFund.units || 0);
    const c = Number(item.userFund.avg_cost || 0);
    setPosUnits(u > 0 ? String(u) : "");
    setPosAvgCost(c > 0 ? String(c) : "");
    setPosTotalCost(u > 0 && c > 0 ? (u * c).toFixed(2) : "");
    setPosFirstBuy(item.userFund.first_buy_date ?? "");
    setPosMonthlyDca(
      item.userFund.monthly_dca_thb ? String(item.userFund.monthly_dca_thb) : ""
    );
    setError(null);
    setStatusMsg(null);
    setActiveDrawer({ fundCode: item.userFund.fund_code, mode: "position" });
  }

  function openDcaDrawer(item: WatchlistItem) {
    setDcaAmount(
      item.userFund.monthly_dca_thb ? String(item.userFund.monthly_dca_thb) : ""
    );
    setDcaNav(
      item.latestNav?.nav_value !== undefined
        ? Number(item.latestNav.nav_value).toFixed(4)
        : ""
    );
    setDcaDate(new Date().toISOString().slice(0, 10));
    setDcaNote("");
    setError(null);
    setStatusMsg(null);
    setActiveDrawer({ fundCode: item.userFund.fund_code, mode: "dca" });
  }

  async function handleSavePosition(e: FormEvent, item: WatchlistItem) {
    e.preventDefault();
    const { units: unitsNum, avgCost: avgCostNum } = resolveSetPosition({
      units: posUnits,
      avgCost: posAvgCost,
      totalCost: posTotalCost,
    });
    if (!Number.isFinite(unitsNum) || unitsNum < 0) {
      setError("Units must be 0 or greater.");
      return;
    }
    if (!Number.isFinite(avgCostNum) || avgCostNum < 0) {
      setError("Avg Cost must be 0 or greater.");
      return;
    }

    const monthlyNum = posMonthlyDca.trim() ? Number(posMonthlyDca) : null;
    const firstBuy = posFirstBuy.trim() || null;

    setBusyId(item.userFund.id);
    setError(null);
    const supabase = createClient();
    const { data: updatedRows, error: updateErr } = await supabase
      .from("user_funds")
      .update({
        units: unitsNum,
        avg_cost: avgCostNum,
        first_buy_date: firstBuy,
        monthly_dca_thb: monthlyNum,
      })
      .eq("id", item.userFund.id)
      .eq("user_id", userId)
      .select(
        "id, user_id, fund_code, alert_nav_drop_pct, is_active, created_at, units, avg_cost, first_buy_date, monthly_dca_thb"
      );

    setBusyId(null);
    const check = validateUpdateResult(updatedRows, updateErr);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const updatedRow = check.row;

    setItems((prev) =>
      prev.map((it) =>
        it.userFund.id === item.userFund.id
          ? {
              ...it,
              userFund: {
                ...it.userFund,
                units: Number(updatedRow.units),
                avg_cost: Number(updatedRow.avg_cost),
                first_buy_date: updatedRow.first_buy_date,
                monthly_dca_thb: updatedRow.monthly_dca_thb,
              },
            }
          : it
      )
    );
    setActiveDrawer(null);
    setStatusMsg(`Updated position for ${item.userFund.fund_code}.`);
    router.refresh();
  }

  async function handleAddDca(e: FormEvent, item: WatchlistItem) {
    e.preventDefault();
    const amount = Number(dcaAmount);
    const navPrice = Number(dcaNav);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Amount (THB) must be greater than 0.");
      return;
    }
    if (!Number.isFinite(navPrice) || navPrice <= 0) {
      setError("NAV Price must be greater than 0.");
      return;
    }
    if (!dcaDate) {
      setError("Buy Date is required.");
      return;
    }

    const { unitsAdded, newUnits, newAvgCost, nextFirstBuyDate: nextFirstBuy } =
      applyDcaBuy({
        oldUnits: Number(item.userFund.units || 0),
        oldAvgCost: Number(item.userFund.avg_cost || 0),
        amountThb: amount,
        navPrice,
        existingFirstBuyDate: item.userFund.first_buy_date,
        txDate: dcaDate,
      });

    setBusyId(item.userFund.id);
    setError(null);
    const supabase = createClient();

    const { data: insertedTx, error: txErr } = await supabase
      .from("user_dca_transactions")
      .insert({
        user_id: userId,
        fund_code: item.userFund.fund_code,
        tx_date: dcaDate,
        amount_thb: amount,
        nav_price: navPrice,
        units_added: unitsAdded,
        note: dcaNote.trim() || null,
      })
      .select(
        "id, user_id, fund_code, tx_date, amount_thb, nav_price, units_added, note, created_at"
      )
      .single();

    if (txErr) {
      setBusyId(null);
      setError(txErr.message);
      return;
    }

    const { data: updatedRows, error: ufErr } = await supabase
      .from("user_funds")
      .update({
        units: newUnits,
        avg_cost: newAvgCost,
        first_buy_date: nextFirstBuy,
      })
      .eq("id", item.userFund.id)
      .eq("user_id", userId)
      .select("units, avg_cost, first_buy_date");

    setBusyId(null);
    const check = validateUpdateResult(updatedRows, ufErr);
    if (!check.ok) {
      setError(
        ufErr
          ? check.error
          : "Transaction saved, but failed to update fund position."
      );
      return;
    }

    setItems((prev) =>
      prev.map((it) =>
        it.userFund.id === item.userFund.id
          ? {
              ...it,
              userFund: {
                ...it.userFund,
                units: newUnits,
                avg_cost: newAvgCost,
                first_buy_date: nextFirstBuy,
              },
              dcaTransactions: [
                insertedTx as DcaTransaction,
                ...it.dcaTransactions,
              ].sort((a, b) => b.tx_date.localeCompare(a.tx_date)),
            }
          : it
      )
    );
    setActiveDrawer(null);
    setStatusMsg(
      `Recorded +${unitsAdded.toFixed(4)} units for ${item.userFund.fund_code}.`
    );
    router.refresh();
  }

  async function handleDeleteTx(item: WatchlistItem, tx: DcaTransaction) {
    setBusyId(tx.id);
    setError(null);
    const supabase = createClient();

    const { error: delErr } = await supabase
      .from("user_dca_transactions")
      .delete()
      .eq("id", tx.id);

    if (delErr) {
      setBusyId(null);
      setError(delErr.message);
      return;
    }

    const { newUnits: remUnits, newAvgCost: nextAvg } = applyDcaDelete({
      oldUnits: Number(item.userFund.units || 0),
      oldAvgCost: Number(item.userFund.avg_cost || 0),
      txUnitsAdded: Number(tx.units_added),
      txAmountThb: Number(tx.amount_thb),
    });

    const { data: updatedRows, error: ufErr } = await supabase
      .from("user_funds")
      .update({ units: remUnits, avg_cost: nextAvg })
      .eq("id", item.userFund.id)
      .eq("user_id", userId)
      .select("units, avg_cost");

    setBusyId(null);
    const check = validateUpdateResult(updatedRows, ufErr);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setItems((prev) =>
      prev.map((it) =>
        it.userFund.id === item.userFund.id
          ? {
              ...it,
              userFund: { ...it.userFund, units: remUnits, avg_cost: nextAvg },
              dcaTransactions: it.dcaTransactions.filter((t) => t.id !== tx.id),
            }
          : it
      )
    );
    setStatusMsg(`Removed DCA entry for ${item.userFund.fund_code}.`);
    router.refresh();
  }

  async function handleSaveThreshold(userFundId: string) {
    const raw = (thresholds[userFundId] ?? "").trim();
    const parsed = raw === "" ? null : Number(raw);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0)) {
      setError("Drop alert threshold must be a positive number.");
      return;
    }
    setBusyId(userFundId);
    setError(null);
    const supabase = createClient();
    const { data: updatedRows, error: updErr } = await supabase
      .from("user_funds")
      .update({ alert_nav_drop_pct: parsed })
      .eq("id", userFundId)
      .eq("user_id", userId)
      .select("id, alert_nav_drop_pct");
    setBusyId(null);
    const check = validateUpdateResult(updatedRows, updErr);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setItems((prev) =>
      prev.map((it) =>
        it.userFund.id === userFundId
          ? { ...it, userFund: { ...it.userFund, alert_nav_drop_pct: parsed } }
          : it
      )
    );
    setStatusMsg("Saved drop alert threshold.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-white">
            Portfolio &amp; Terminal Config
          </h1>
          <p className="text-xs text-zinc-400">
            Manage manual holdings, DCA transactions, drop alerts, and LINE OA.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <div aria-live="polite">
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
        {statusMsg && !error && (
          <p className="rounded-lg border border-zinc-800 bg-[#18181B] px-3.5 py-2 text-xs text-zinc-300">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Section 1: Portfolio Holdings & DCA Manager */}
      <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
        <h2 className="text-sm font-semibold text-white">
          Portfolio Holdings &amp; DCA Manager
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Sync existing units or log recurring DCA buys to track P/L and chart
          buy markers.
        </p>

        {items.length === 0 ? (
          <p className="mt-4 text-xs text-zinc-500">
            No funds in your watchlist yet. Add funds from the Dashboard first.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-zinc-800/80">
            {items.map((item) => {
              const code = item.userFund.fund_code;
              const units = Number(item.userFund.units || 0);
              const avgCost = Number(item.userFund.avg_cost || 0);
              const nav = item.latestNav?.nav_value
                ? Number(item.latestNav.nav_value)
                : null;
              const totalCost = units * avgCost;
              const value = nav !== null ? units * nav : null;
              const pl = value !== null ? value - totalCost : null;
              const plPct =
                pl !== null && totalCost > 0 ? (pl / totalCost) * 100 : null;
              const isPosOpen =
                activeDrawer?.fundCode === code &&
                activeDrawer.mode === "position";
              const isDcaOpen =
                activeDrawer?.fundCode === code && activeDrawer.mode === "dca";
              const histOpen = Boolean(expandedHistory[code]);

              return (
                <div key={code} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        translate="no"
                        className="text-sm font-semibold text-white"
                      >
                        {code}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {item.fundName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          isPosOpen
                            ? setActiveDrawer(null)
                            : openPositionDrawer(item)
                        }
                        className="rounded-md border border-zinc-700 bg-[#18181B] px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
                      >
                        Set Position
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isDcaOpen
                            ? setActiveDrawer(null)
                            : openDcaDrawer(item)
                        }
                        className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
                      >
                        + DCA
                      </button>
                      {item.dcaTransactions.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistory((prev) => ({
                              ...prev,
                              [code]: !prev[code],
                            }))
                          }
                          className="rounded-md border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:text-zinc-200"
                        >
                          History ({item.dcaTransactions.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs tabular-nums sm:grid-cols-5">
                    <div>
                      <p className="text-[11px] text-zinc-500">Units</p>
                      <p className="font-mono font-medium text-zinc-200">
                        {units > 0 ? units.toFixed(4) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Avg Cost</p>
                      <p className="font-mono font-medium text-zinc-200">
                        {avgCost > 0 ? avgCost.toFixed(4) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Cost (THB)</p>
                      <p className="font-mono font-medium text-zinc-200">
                        {totalCost > 0 ? `฿${fmtThb(totalCost)}` : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Value (THB)</p>
                      <p className="font-mono font-semibold text-white">
                        {value !== null && units > 0
                          ? `฿${fmtThb(value)}`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Unrealized P/L</p>
                      <p
                        className={`font-mono font-semibold ${
                          pl !== null && units > 0
                            ? pl > 0
                              ? "text-emerald-400"
                              : pl < 0
                                ? "text-rose-400"
                                : "text-zinc-300"
                            : "text-zinc-500"
                        }`}
                      >
                        {pl !== null && units > 0
                          ? `${pl >= 0 ? "+" : ""}฿${fmtThb(pl)}${
                              plPct !== null
                                ? ` (${plPct >= 0 ? "+" : ""}${plPct.toFixed(2)}%)`
                                : ""
                            }`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {isPosOpen && (
                    <form
                      onSubmit={(e) => handleSavePosition(e, item)}
                      className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-zinc-800 bg-[#18181B] p-3.5 text-xs sm:grid-cols-5"
                    >
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Units
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={posUnits}
                          onChange={(e) => {
                            const v = e.target.value;
                            setPosUnits(v);
                            const u = Number(v);
                            const tc = Number(posTotalCost);
                            if (u > 0 && tc > 0) {
                              setPosAvgCost((tc / u).toFixed(4));
                            }
                          }}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Avg Cost
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={posAvgCost}
                          onChange={(e) => {
                            const v = e.target.value;
                            setPosAvgCost(v);
                            const u = Number(posUnits);
                            const c = Number(v);
                            if (u > 0 && c > 0) {
                              setPosTotalCost((u * c).toFixed(2));
                            }
                          }}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Total Cost (THB)
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={posTotalCost}
                          onChange={(e) => {
                            const v = e.target.value;
                            setPosTotalCost(v);
                            const u = Number(posUnits);
                            const tc = Number(v);
                            if (u > 0 && tc > 0) {
                              setPosAvgCost((tc / u).toFixed(4));
                            }
                          }}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          First Buy Date
                        </label>
                        <input
                          type="date"
                          value={posFirstBuy}
                          onChange={(e) => setPosFirstBuy(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          type="submit"
                          disabled={busyId === item.userFund.id}
                          className="rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
                        >
                          {busyId === item.userFund.id ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveDrawer(null)}
                          className="rounded border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {isDcaOpen && (
                    <form
                      onSubmit={(e) => handleAddDca(e, item)}
                      className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-zinc-800 bg-[#18181B] p-3.5 text-xs sm:grid-cols-5"
                    >
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Amount (THB)
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          required
                          value={dcaAmount}
                          onChange={(e) => setDcaAmount(e.target.value)}
                          placeholder="5000"
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          NAV Price
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.0001"
                          required
                          value={dcaNav}
                          onChange={(e) => setDcaNav(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Buy Date
                        </label>
                        <input
                          type="date"
                          required
                          value={dcaDate}
                          onChange={(e) => setDcaDate(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400">
                          Note (optional)
                        </label>
                        <input
                          type="text"
                          value={dcaNote}
                          onChange={(e) => setDcaNote(e.target.value)}
                          placeholder="Monthly DCA"
                          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-white"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          type="submit"
                          disabled={busyId === item.userFund.id}
                          className="rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
                        >
                          {busyId === item.userFund.id ? "Adding…" : "Record Buy"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveDrawer(null)}
                          className="rounded border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {histOpen && item.dcaTransactions.length > 0 && (
                    <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-800 bg-[#09090B]">
                      <table className="w-full text-left text-[11px] tabular-nums">
                        <thead className="border-b border-zinc-800 text-zinc-500">
                          <tr>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                            <th className="px-3 py-2 text-right">NAV</th>
                            <th className="px-3 py-2 text-right">Units</th>
                            <th className="px-3 py-2">Note</th>
                            <th className="px-3 py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {item.dcaTransactions.map((tx) => (
                            <tr key={tx.id}>
                              <td className="px-3 py-1.5 font-mono text-zinc-300">
                                {tx.tx_date}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono text-zinc-200">
                                ฿{fmtThb(Number(tx.amount_thb))}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono text-zinc-300">
                                {Number(tx.nav_price).toFixed(4)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono text-zinc-300">
                                +{Number(tx.units_added).toFixed(4)}
                              </td>
                              <td className="px-3 py-1.5 text-zinc-400">
                                {tx.note ?? "—"}
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                <button
                                  type="button"
                                  disabled={busyId === tx.id}
                                  onClick={() => handleDeleteTx(item, tx)}
                                  className="text-rose-400 hover:text-rose-300 disabled:opacity-50"
                                >
                                  {busyId === tx.id ? "Deleting…" : "Delete"}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Drop Alert Thresholds */}
      <section className="rounded-xl border border-zinc-800 bg-[#111215] p-5">
        <h2 className="text-sm font-semibold text-white">
          Drop Alert Thresholds
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Receive a LINE OA push alert when a fund drops by at least this
          percentage in a single day.
        </p>

        <div className="mt-4 divide-y divide-zinc-800/70">
          {items.map((item) => (
            <div
              key={item.userFund.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
            >
              <span translate="no" className="font-semibold text-zinc-200">
                {item.userFund.fund_code}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  placeholder="1.5"
                  value={thresholds[item.userFund.id] ?? ""}
                  onChange={(e) =>
                    setThresholds((prev) => ({
                      ...prev,
                      [item.userFund.id]: e.target.value,
                    }))
                  }
                  className="w-24 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-white tabular-nums"
                />
                <span className="text-zinc-500">%</span>
                <button
                  type="button"
                  disabled={busyId === item.userFund.id}
                  onClick={() => handleSaveThreshold(item.userFund.id)}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50"
                >
                  {busyId === item.userFund.id ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: LINE OA Connection */}
      <div id="line-oa">
        <LineLinkPanel
          userId={userId}
          initialLineUserId={lineUserId}
          initialCode={initialCode}
        />
      </div>
    </div>
  );
}
