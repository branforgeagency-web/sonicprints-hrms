"use client";

import * as React from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Copy, Download, Minus, Plus, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, formatCurrency } from "@/lib/utils";
import { RowDeleteButton } from "@/components/ui/row-delete-button";
import { Loader } from "@/components/ui/loader";

const NOTES = [500, 200, 100, 50, 20, 10] as const;
const COINS = [10, 5, 2, 1] as const;

type Pieces = Record<string, number>;
interface CountDoc {
  notes: Pieces;
  coins: Pieces;
  notesTotal: number;
  coinsTotal: number;
  total: number;
  remarks: string;
  countedByName: string;
}
interface DayRow {
  date: string;
  count: CountDoc | null;
  opening: number | null;
  openingFromEntry: boolean;
  received: number;
  expenses: number;
  purchases: number;
  cashIn: number;
  cashOut: number;
  expected: number | null;
  difference: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const showDate = (s: string) => `${s.slice(8, 10)}-${MON[Number(s.slice(5, 7)) - 1]}-${s.slice(0, 4)}`;
const emptyPieces = (vals: readonly number[]) => Object.fromEntries(vals.map((v) => [String(v), 0])) as Pieces;

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function DiffBadge({ diff }: { diff: number | null }) {
  if (diff === null) return <span className="text-[#9aa29c]">—</span>;
  if (Math.abs(diff) < 0.005) return <span className="font-medium text-emerald-700">Matches</span>;
  return (
    <span className={cn("font-semibold", diff < 0 ? "text-red-700" : "text-sky-700")}>
      {diff < 0 ? `Short ${num(-diff)}` : `Excess ${num(diff)}`}
    </span>
  );
}

export function CashCountClient({ canManage }: { canManage: boolean }) {
  const [month, setMonth] = React.useState(() => ymd(new Date()).slice(0, 7));
  const [days, setDays] = React.useState<DayRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [date, setDate] = React.useState(() => ymd(new Date()));
  const [notes, setNotes] = React.useState<Pieces>(() => emptyPieces(NOTES));
  const [coins, setCoins] = React.useState<Pieces>(() => emptyPieces(COINS));
  const [remarks, setRemarks] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [loadedFor, setLoadedFor] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/cash-counts?month=${month}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) setDays(json.days ?? []);
        else toast.error(json.error || "Could not load cash counts");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [month, version]);

  // Load the saved count into the form when the chosen date's data arrives.
  const day = days.find((d) => d.date === date) ?? null;
  const formKey = `${date}|${day ? JSON.stringify(day.count) : "none"}`;
  if (formKey !== loadedFor && (day || date.slice(0, 7) !== month)) {
    setLoadedFor(formKey);
    if (day?.count) {
      setNotes({ ...emptyPieces(NOTES), ...day.count.notes });
      setCoins({ ...emptyPieces(COINS), ...day.count.coins });
      setRemarks(day.count.remarks ?? "");
    } else {
      setNotes(emptyPieces(NOTES));
      setCoins(emptyPieces(COINS));
      setRemarks("");
    }
  }

  const notesTotal = NOTES.reduce((a, v) => a + v * (notes[String(v)] || 0), 0);
  const coinsTotal = COINS.reduce((a, v) => a + v * (coins[String(v)] || 0), 0);
  const total = notesTotal + coinsTotal;
  const liveDiff = day && day.expected !== null ? Math.round((total - day.expected) * 100) / 100 : null;

  function pickDate(d: string) {
    setEditing(false);
    setDate(d);
    if (d.slice(0, 7) !== month) {
      setLoading(true);
      setMonth(d.slice(0, 7));
    }
  }

  async function copyPrevious() {
    const res = await fetch(`/api/cash-counts/previous?date=${date}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.count) return toast.error("No earlier count to copy");
    setNotes({ ...emptyPieces(NOTES), ...json.count.notes });
    setCoins({ ...emptyPieces(COINS), ...json.count.coins });
    toast.success(`Copied count of ${showDate(String(json.count.date).slice(0, 10))}`);
  }

  async function save() {
    setBusy(true);
    let res: Response;
    try {
      res = await fetch(day?.count && editing ? `/api/cash-counts/${date}` : "/api/cash-counts", {
        method: day?.count && editing ? "PATCH" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, notes, coins, remarks }),
      });
    } catch {
      setBusy(false);
      return toast.error("Network error while saving cash count");
    }
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(`Cash count saved for ${showDate(date)}`);
    setEditing(false);
    setVersion((v) => v + 1);
  }

  function cancelEdit() {
    if (day?.count) {
      setNotes({ ...emptyPieces(NOTES), ...day.count.notes });
      setCoins({ ...emptyPieces(COINS), ...day.count.coins });
      setRemarks(day.count.remarks ?? "");
    }
    setEditing(false);
  }

  async function remove() {
    if (!window.confirm(`Delete the cash count for ${showDate(date)}?`)) return;
    const res = await fetch(`/api/cash-counts/${date}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Count deleted");
    setVersion((v) => v + 1);
  }

  const counter = (kind: "note" | "coin", value: number) => {
    const state = kind === "note" ? notes : coins;
    const setter = kind === "note" ? setNotes : setCoins;
    const k = String(value);
    const pcs = state[k] || 0;
    const change = (n: number) => setter((s) => ({ ...s, [k]: Math.max(0, n) }));
    return (
      <div key={`${kind}${value}`} className="grid grid-cols-[64px_1fr_96px] items-center gap-2">
        <span className={cn("rounded-md px-2 py-1 text-center text-sm font-semibold", kind === "note" ? "bg-[#eef3ef] text-[#0d1f14]" : "bg-[#fdf3eb] text-[#b85a14]")}>
          ₹{value}
        </span>
        <div className="flex items-center gap-1">
          <Button type="button" size="icon" variant="outline" className="h-9 w-9" disabled={Boolean(day?.count && !editing)} aria-label={`One less ₹${value} ${kind}`} onClick={() => change(pcs - 1)}>
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <Input
            type="number"
            disabled={Boolean(day?.count && !editing)}
            min={0}
            step={1}
            inputMode="numeric"
            className="h-9 w-20 text-center tabular-nums"
            aria-label={`₹${value} ${kind}s`}
            value={pcs || ""}
            placeholder="0"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => change(Math.floor(Number(e.target.value) || 0))}
          />
          <Button type="button" size="icon" variant="outline" className="h-9 w-9" disabled={Boolean(day?.count && !editing)} aria-label={`One more ₹${value} ${kind}`} onClick={() => change(pcs + 1)}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
        <span className="text-right text-sm tabular-nums text-[#465249]">{num(value * pcs)}</span>
      </div>
    );
  };

  const [y, m] = month.split("-").map(Number);
  const counted = days.filter((d) => d.count);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Daily Cash Count</h1>
          <p className="text-sm text-[#5c665e]">Count the drawer by notes and coins. Expected cash = (Today opening cash + Today cash payment received) − (Total cash expenses + Today cash purchase).</p>
        </div>
        <a
          href={`/api/cash-counts/export?month=${month}`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
        >
          <Download className="h-4 w-4" />
          Export {MON[m - 1]} {y}
        </a>
      </div>

      {/* Entry */}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-4">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cc-date">Date</Label>
              <Input id="cc-date" type="date" className="w-44" max={ymd(new Date())} value={date} onChange={(e) => e.target.value && pickDate(e.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={copyPrevious} disabled={Boolean(day?.count && !editing)}>
              <Copy className="h-4 w-4" />
              Copy previous day
            </Button>
            {day?.count && (
              <div className="flex items-center gap-2 pb-1">
                <span className="text-xs text-[#7a837c]">Saved · counted by {day.count.countedByName}</span>
                {!editing && <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" />Edit Count</Button>}
              </div>
            )}
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#5c665e]">Notes</div>
              {NOTES.map((v) => counter("note", v))}
              <div className="flex justify-between border-t border-[#efece6] pt-2 text-sm font-semibold">
                <span>Notes Total</span>
                <span className="tabular-nums">{num(notesTotal)}</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#5c665e]">Coins</div>
              {COINS.map((v) => counter("coin", v))}
              <div className="flex justify-between border-t border-[#efece6] pt-2 text-sm font-semibold">
                <span>Coin Total</span>
                <span className="tabular-nums">{num(coinsTotal)}</span>
              </div>
              <div className="space-y-1.5 pt-3">
                <Label htmlFor="cc-remarks">Remarks</Label>
                <Input id="cc-remarks" disabled={Boolean(day?.count && !editing)} placeholder="e.g. ₹59 excess coins found" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl bg-[#0d1f14] p-5 text-white">
            <div className="text-xs uppercase tracking-wide text-white/60">Net Total · {showDate(date)}</div>
            <div className="mt-1 text-3xl font-bold tabular-nums">{formatCurrency(total)}</div>
            <div className="mt-1 text-xs text-white/60">
              Notes {num(notesTotal)} · Coins {num(coinsTotal)}
            </div>
          </div>
          <div className="space-y-2 rounded-xl border border-[#e5e2dc] bg-white p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5c665e]">
                Today opening cash
                {day && day.opening != null && !day.openingFromEntry && <span className="block text-[10.5px] text-[#9aa29c]">carried from previous day</span>}
              </span>
              <span className="tabular-nums">{day?.opening != null ? num(day.opening) : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c665e]">Today cash payment received</span>
              <span className="tabular-nums text-emerald-700">+{num(day?.received ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c665e]">Total cash expenses</span>
              <span className="tabular-nums text-red-700">−{num(day?.expenses ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c665e]">Today cash purchase</span>
              <span className="tabular-nums text-red-700">−{num(day?.purchases ?? 0)}</span>
            </div>
            <div className="flex justify-between border-t border-[#efece6] pt-2">
              <span className="text-[#5c665e]">Expected in drawer</span>
              <span className="font-semibold tabular-nums">{day?.expected != null ? num(day.expected) : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c665e]">Counted vs expected</span>
              <DiffBadge diff={liveDiff} />
            </div>
            {day?.expected == null && <p className="text-xs text-[#7a837c]">Expected appears once there is an opening cash figure: add an &ldquo;Opening balance&rdquo; cash entry in Payments, or save an earlier count.</p>}
          </div>
          <div className="flex gap-2">
            {editing && day?.count && (
              <Button type="button" variant="outline" onClick={cancelEdit} disabled={busy}>
                Cancel
              </Button>
            )}
            <Button className="flex-1" onClick={save} disabled={busy || Boolean(day?.count && !editing)}>
              {busy ? "Saving…" : day?.count ? "Update Count" : "Save Count"}
            </Button>
            {canManage && day?.count && (
              <Button variant="outline" className="text-red-700" onClick={remove} aria-label="Delete count">
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Month table */}
      <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => { setLoading(true); setMonth((v) => shiftMonth(v, -1)); }}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-[110px] text-center text-sm font-semibold text-[#0d1f14]">
          {MON[m - 1]} {y}
        </span>
        <Button size="icon" variant="outline" aria-label="Next month" onClick={() => { setLoading(true); setMonth((v) => shiftMonth(v, 1)); }}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <span className="text-xs text-[#7a837c]">{counted.length} day{counted.length === 1 ? "" : "s"} counted · click a row to open it</span>
      </div>

      <div className="max-h-[60vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Cash counts for the month" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] text-[10.5px] font-semibold uppercase tracking-wide">
            <tr className="bg-[#0d1f14] text-white">
              <th className="px-2.5 py-2 text-left" rowSpan={2}>Date</th>
              <th className="border-l border-white/15 px-2 py-1 text-center" colSpan={7}>Notes</th>
              <th className="border-l border-white/15 px-2 py-1 text-center" colSpan={5}>Coins</th>
              <th className="border-l border-white/15 px-2.5 py-2 text-right" rowSpan={2}>Net Total</th>
              <th className="border-l border-white/15 px-2.5 py-2 text-right" rowSpan={2}>Opening</th>
              <th className="px-2.5 py-2 text-right" rowSpan={2}>Received</th>
              <th className="px-2.5 py-2 text-right" rowSpan={2}>Expenses</th>
              <th className="px-2.5 py-2 text-right" rowSpan={2}>Purchase</th>
              <th className="px-2.5 py-2 text-right" rowSpan={2}>Expected</th>
              <th className="px-2.5 py-2 text-right" rowSpan={2}>Short / Excess</th>
              <th className="px-2" rowSpan={2} aria-label="Actions" />
            </tr>
            <tr className="bg-[#1c3324] text-white/90">
              {NOTES.map((v) => (
                <th key={`n${v}`} className="border-l border-white/10 px-2 py-1.5 text-right">{v}</th>
              ))}
              <th className="px-2 py-1.5 text-right">Total</th>
              {COINS.map((v) => (
                <th key={`c${v}`} className="border-l border-white/10 px-2 py-1.5 text-right">{v}</th>
              ))}
              <th className="px-2 py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {loading && days.length === 0 ? (
              <tr>
                <td colSpan={21} className="py-2 text-center">
                  <Loader label="Loading cash counts..." />
                </td>
              </tr>
            ) : days.length === 0 ? (
              <tr>
                <td colSpan={21} className="py-10 text-center text-sm text-[#5c665e]">
                  Nothing for this month yet.
                </td>
              </tr>
            ) : (
              days.map((d, i) => {
                const c = d.count;
                return (
                  <tr
                    key={d.date}
                    onClick={() => pickDate(d.date)}
                    className={cn(
                      "cursor-pointer [&>td]:border-b [&>td]:border-[#efece6] hover:bg-[#fdf3eb]",
                      d.date === date ? "bg-[#fdf3eb]" : i % 2 ? "bg-[#faf8f4]" : "bg-white",
                      !c && "text-[#9aa29c]"
                    )}
                  >
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-medium">{showDate(d.date)}</td>
                    {NOTES.map((v) => (
                      <td key={`n${v}`} className="px-2 py-1.5 text-right tabular-nums">{c ? c.notes?.[String(v)] ?? 0 : ""}</td>
                    ))}
                    <td className="px-2 py-1.5 text-right font-medium tabular-nums">{c ? num(c.notesTotal) : ""}</td>
                    {COINS.map((v) => (
                      <td key={`c${v}`} className="px-2 py-1.5 text-right tabular-nums">{c ? c.coins?.[String(v)] ?? 0 : ""}</td>
                    ))}
                    <td className="px-2 py-1.5 text-right font-medium tabular-nums">{c ? num(c.coinsTotal) : ""}</td>
                    <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-[#0d1f14]">{c ? num(c.total) : "Not counted"}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">{d.opening != null ? num(d.opening) : "—"}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-emerald-700">{d.received ? num(d.received) : "—"}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-red-700">{d.expenses ? num(d.expenses) : "—"}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-red-700">{d.purchases ? num(d.purchases) : "—"}</td>
                    <td className="px-2.5 py-1.5 text-right font-medium tabular-nums">{d.expected != null ? num(d.expected) : "—"}</td>
                    <td className="px-2.5 py-1.5 text-right">
                      <DiffBadge diff={d.difference} />
                    </td>
                    <td className="px-1 py-0.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {c && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Edit cash count for ${showDate(d.date)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              pickDate(d.date);
                              setEditing(true);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canManage && c && (
                          <RowDeleteButton
                            url={`/api/cash-counts/${d.date}`}
                            label={`cash count of ${showDate(d.date)}`}
                            onDeleted={() => setVersion((v) => v + 1)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
