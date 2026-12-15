"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { cn, formatCurrency } from "@/lib/utils";
import { ListSelect, useLists } from "@/components/ui/list-select";

type Mode = "cash" | "upi" | "neft";

interface ExpenseRow {
  _id: string;
  expenseNumber: string;
  date: string;
  head: string;
  particulars: string;
  mode: Mode;
  amount: number;
  gstType: "gst" | "non-gst";
  gstAmount: number;
  staffName: string;
  forCustomer: string;
  notes: string;
  paidByName: string;
}

interface Totals {
  count: number;
  total: number;
  cash: number;
  upi: number;
  neft: number;
  gst: number;
}

const MODE_LABEL: Record<Mode, string> = { cash: "Cash - Dr", upi: "UPI - Dr", neft: "NEFT - Dr" };
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const showDate = (s: string) =>
  new Date(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

type Preset = "today" | "month" | "lastMonth" | "custom";
function presetRange(p: Preset) {
  const now = new Date();
  if (p === "today") return { from: ymd(now), to: ymd(now) };
  if (p === "month") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
  if (p === "lastMonth")
    return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  return null;
}

const EMPTY_TOTALS: Totals = { count: 0, total: 0, cash: 0, upi: 0, neft: 0, gst: 0 };

const EXPENSE_HEAD_LISTS = ["expense-head"] as const;

export function DailyExpensesClient({ canManage, currentUserId }: { canManage: boolean; currentUserId: string }) {
  const [preset, setPreset] = React.useState<Preset>("month");
  const [range, setRange] = React.useState(() => presetRange("month")!);
  const [mode, setMode] = React.useState<"all" | Mode>("all");
  const [head, setHead] = React.useState("all");
  const [gstType, setGstType] = React.useState<"all" | "gst" | "non-gst">("all");
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<ExpenseRow[]>([]);
  const [totals, setTotals] = React.useState<Totals>(EMPTY_TOTALS);
  const [byHead, setByHead] = React.useState<Array<{ _id: string; total: number; count: number }>>([]);
  const [heads, setHeads] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [newOpen, setNewOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ExpenseRow | null>(null);
  const [lookups, setLookups] = React.useState<{ staff: Array<{ _id: string; name: string }>; customers: string[] }>({ staff: [], customers: [] });
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  const query = React.useMemo(() => {
    const p = new URLSearchParams({ from: range.from, to: range.to, mode, head, gstType });
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [range, mode, head, gstType, search]);

  React.useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/daily-expenses?${query}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setRows(json.expenses ?? []);
          setTotals(json.totals ?? EMPTY_TOTALS);
          setByHead(json.byHead ?? []);
          setHeads(json.heads ?? []);
        } else toast.error(json.error || "Could not load expenses");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [query, version]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/sales/suggestions");
      if (res.ok && !cancelled) {
        const j = await res.json();
        setLookups({ staff: j.staff ?? [], customers: (j.customers ?? []).map((c: { name: string }) => c.name) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function remove(e: ExpenseRow) {
    if (!window.confirm(`Delete ${e.expenseNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/daily-expenses/${e._id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Expense deleted");
    setEditing(null);
    reload();
  }

  const cards = [
    { label: "Total Expenses", value: totals.total, sub: `${totals.count} entr${totals.count === 1 ? "y" : "ies"}` },
    { label: "Cash", value: totals.cash, sub: "Cash - Dr" },
    { label: "UPI", value: totals.upi, sub: "UPI - Dr" },
    { label: "NEFT", value: totals.neft, sub: "NEFT - Dr" },
    { label: "Biggest Head", value: byHead[0]?.total ?? 0, sub: byHead[0]?._id ?? "—" },
  ];
  const maxHead = Math.max(1, ...byHead.map((h) => h.total));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Daily Expenses</h1>
          <p className="text-sm text-[#5c665e]">
            Running costs paid out — transport, courier, repairs, travel allowance, bills.
            {canManage ? "" : " Showing expenses you paid."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/daily-expenses/export?${query}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </a>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" />
            New Expense
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([
          ["today", "Today"],
          ["month", "This Month"],
          ["lastMonth", "Last Month"],
          ["custom", "Custom"],
        ] as const).map(([p, label]) => (
          <Button
            key={p}
            size="sm"
            variant={preset === p ? "default" : "outline"}
            onClick={() => {
              setPreset(p);
              const r = presetRange(p);
              if (r) setRange(r);
            }}
          >
            {label}
          </Button>
        ))}
        <Input
          type="date"
          className="h-9 w-40"
          aria-label="From date"
          value={range.from}
          onChange={(e) => {
            setPreset("custom");
            setRange((r) => ({ ...r, from: e.target.value }));
          }}
        />
        <span className="text-sm text-[#5c665e]">to</span>
        <Input
          type="date"
          className="h-9 w-40"
          aria-label="To date"
          value={range.to}
          onChange={(e) => {
            setPreset("custom");
            setRange((r) => ({ ...r, to: e.target.value }));
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search particulars, staff, customer, SL no…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-48" value={head} onChange={(e) => setHead(e.target.value)} aria-label="Expense head">
          <option value="all">All Expense Heads</option>
          {heads.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </Select>
        <Select className="w-36" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Payment mode">
          <option value="all">All Modes</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="neft">NEFT</option>
        </Select>
        <Select className="w-36" value={gstType} onChange={(e) => setGstType(e.target.value as typeof gstType)} aria-label="Type">
          <option value="all">GST &amp; Non GST</option>
          <option value="gst">GST</option>
          <option value="non-gst">Non GST</option>
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-[#e5e2dc] bg-white p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-[#5c665e]">{c.label}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#0d1f14]">{formatCurrency(c.value)}</div>
            <div className="truncate text-xs text-[#7a837c]">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="max-h-[65vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Daily expenses register" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-[#0d1f14] text-[10.5px] font-semibold uppercase tracking-wide text-white">
            <tr>
              {["SL No", "Date", "Particulars", "Payment Mode", "Amount", "Type", "Expense Head", "Paid By"].map((h) => (
                <th key={h} className={cn("whitespace-nowrap px-2.5 py-2.5", h === "Amount" ? "text-right" : "text-left")}>
                  {h}
                </th>
              ))}
              {canManage && <th className="px-2.5" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-sm text-[#5c665e]">
                  Loading expenses…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-sm text-[#5c665e]">
                  No expenses for this period.
                </td>
              </tr>
            ) : (
              rows.map((e, i) => (
                <tr key={e._id} className={cn("align-top [&>td]:border-b [&>td]:border-[#efece6]", i % 2 ? "bg-[#faf8f4]" : "bg-white")}>
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono font-medium">{e.expenseNumber}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{showDate(e.date)}</td>
                  <td className="min-w-[280px] max-w-[460px] px-2.5 py-2">
                    {e.particulars}
                    {(e.staffName || e.forCustomer || e.notes) && (
                      <div className="text-[11px] text-[#7a837c]">
                        {[e.staffName && `Staff: ${e.staffName}`, e.forCustomer && `For: ${e.forCustomer}`, e.notes].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{MODE_LABEL[e.mode]}</td>
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums">{num(e.amount)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">
                    {e.gstType === "gst" ? "GST" : "NON GST"}
                    {e.gstAmount > 0 && <div className="text-[11px] text-[#7a837c]">₹{num(e.gstAmount)}</div>}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{e.head}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{e.paidByName}</td>
                  {canManage && (
                    <td className="px-1.5 py-1 text-right">
                      <div className="inline-flex">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${e.expenseNumber}`} onClick={() => setEditing(e)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${e.expenseNumber}`} title="Delete" onClick={() => remove(e)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 z-[2] bg-[#eef3ef] font-semibold text-[#0d1f14]">
              <tr className="[&>td]:border-t [&>td]:border-[#d6d2c8]">
                <td className="px-2.5 py-2.5" colSpan={4}>
                  TOTAL · {totals.count} entr{totals.count === 1 ? "y" : "ies"}
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(totals.total)}</td>
                <td className="px-2.5 py-2.5 text-[11px] font-normal text-[#465249]" colSpan={canManage ? 4 : 3}>
                  Cash {num(totals.cash)} · UPI {num(totals.upi)} · NEFT {num(totals.neft)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {byHead.length > 0 && (
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-4 md:max-w-2xl">
          <div className="mb-3 text-sm font-semibold text-[#0d1f14]">Where the money went</div>
          <div className="space-y-2">
            {byHead.map((h) => (
              <div key={h._id} className="grid grid-cols-[150px_1fr_110px] items-center gap-3 text-sm">
                <span className="truncate">{h._id}</span>
                <div className="h-2.5 rounded-full bg-[#f1ede5]">
                  <div className="h-2.5 rounded-full bg-[#b85a14]" style={{ width: `${(h.total / maxHead) * 100}%` }} />
                </div>
                <span className="text-right tabular-nums">{formatCurrency(h.total)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <datalist id="dl-expense-staff">
        {lookups.staff.map((s) => (
          <option key={s._id} value={s.name} />
        ))}
      </datalist>
      <datalist id="dl-expense-customers">
        {lookups.customers.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <NewExpenseDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onSaved={reload}
        canManage={canManage}
        currentUserId={currentUserId}
        heads={heads}
        staff={lookups.staff}
      />
      <EditExpenseDialog expense={editing} onClose={() => setEditing(null)} onSaved={reload} onDelete={remove} />
    </div>
  );
}

// ---------------------------------------------------------------------------

const blank = (staffId: string) => ({
  date: ymd(new Date()),
  head: "",
  particulars: "",
  mode: "cash" as Mode,
  amount: "",
  gstType: "non-gst" as "gst" | "non-gst",
  gstAmount: "",
  staffName: "",
  forCustomer: "",
  notes: "",
  staffId,
});

function NewExpenseDialog({
  open,
  onClose,
  onSaved,
  canManage,
  currentUserId,
  heads,
  staff,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  canManage: boolean;
  currentUserId: string;
  heads: string[];
  staff: Array<{ _id: string; name: string }>;
}) {
  const { lists, reload: reloadLists } = useLists(EXPENSE_HEAD_LISTS);
  const [form, setForm] = React.useState(() => blank(currentUserId));
  const [busy, setBusy] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(blank(currentUserId));
  }
  const set = (patch: Partial<ReturnType<typeof blank>>) => setForm((f) => ({ ...f, ...patch }));

  async function save(addAnother: boolean) {
    setBusy(true);
    const res = await fetch("/api/daily-expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        amount: Number(form.amount),
        gstAmount: form.gstType === "gst" ? Number(form.gstAmount) || 0 : 0,
        staffId: canManage ? form.staffId : undefined,
      }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(`Saved ${json.expense?.expenseNumber ?? ""}`);
    onSaved();
    if (addAnother) setForm((f) => ({ ...blank(f.staffId), date: f.date, mode: f.mode }));
    else onClose();
  }

  return (
    <ModalDialog open={open} onClose={onClose} title="New Expense" description="The SL No is created automatically for the month." maxWidthClass="max-w-2xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="de-date">Date</Label>
            <Input id="de-date" type="date" required max={ymd(new Date())} value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Payment Mode</Label>
            <div className="flex gap-1.5">
              {(["cash", "upi", "neft"] as const).map((m) => (
                <Button key={m} type="button" size="sm" className="flex-1" variant={form.mode === m ? "default" : "outline"} onClick={() => set({ mode: m })}>
                  {m.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="de-amount">Amount ₹</Label>
            <Input id="de-amount" type="number" min={0.01} step="any" required inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Expense Head</Label>
          <div className="flex flex-wrap gap-1.5">
            {(lists["expense-head"]?.options.map((o) => o.value) ?? heads).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => set({ head: h })}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs",
                  form.head === h ? "border-[#0d1f14] bg-[#0d1f14] text-white" : "border-[#d6d2c8] bg-white text-[#465249] hover:bg-[#f5f3ee]"
                )}
              >
                {h}
              </button>
            ))}
          </div>
          <ListSelect
            kind="expense-head"
            required
            aria-label="Expense head"
            placeholder="Or choose / add a head…"
            value={form.head}
            list={lists["expense-head"]}
            onAdded={reloadLists}
            onChange={(head) => set({ head })}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="de-part">Particulars</Label>
          <Textarea
            id="de-part"
            required
            className="min-h-[60px]"
            placeholder="e.g. ST Couriers - Menu cards couriered to Ramanathapuram"
            value={form.particulars}
            onChange={(e) => set({ particulars: e.target.value })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <div className="flex gap-1.5">
              {(["non-gst", "gst"] as const).map((g) => (
                <Button key={g} type="button" size="sm" className="flex-1" variant={form.gstType === g ? "default" : "outline"} onClick={() => set({ gstType: g })}>
                  {g === "gst" ? "GST" : "NON GST"}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="de-gst">GST Amount</Label>
            <Input
              id="de-gst"
              type="number"
              min={0}
              step="any"
              disabled={form.gstType !== "gst"}
              placeholder={form.gstType === "gst" ? "Optional" : "—"}
              value={form.gstType === "gst" ? form.gstAmount : ""}
              onChange={(e) => set({ gstAmount: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="de-staffname">Staff (allowance)</Label>
            <Input id="de-staffname" list="dl-expense-staff" placeholder="Optional" value={form.staffName} onChange={(e) => set({ staffName: e.target.value })} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="de-cus">For Customer</Label>
            <Input id="de-cus" list="dl-expense-customers" placeholder="Optional" value={form.forCustomer} onChange={(e) => set({ forCustomer: e.target.value })} />
          </div>
          {canManage ? (
            <div className="space-y-1.5">
              <Label htmlFor="de-paidby">Paid By</Label>
              <Select id="de-paidby" value={form.staffId} onChange={(e) => set({ staffId: e.target.value })}>
                {staff.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="de-notes">Notes</Label>
            <Input id="de-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={(e) => {
              const f = (e.currentTarget as HTMLButtonElement).form;
              if (f && !f.reportValidity()) return;
              save(true);
            }}
          >
            Save &amp; Add Another
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save Expense"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

function EditExpenseDialog({
  expense,
  onClose,
  onSaved,
  onDelete,
}: {
  expense: ExpenseRow | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (e: ExpenseRow) => void;
}) {
  const { lists, reload: reloadLists } = useLists(EXPENSE_HEAD_LISTS);
  const empty = { head: "", particulars: "", gstType: "non-gst" as "gst" | "non-gst", gstAmount: "", staffName: "", forCustomer: "", notes: "" };
  const [form, setForm] = React.useState(empty);
  const [lastId, setLastId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  if ((expense?._id ?? null) !== lastId) {
    setLastId(expense?._id ?? null);
    if (expense)
      setForm({
        head: expense.head,
        particulars: expense.particulars,
        gstType: expense.gstType,
        gstAmount: expense.gstAmount ? String(expense.gstAmount) : "",
        staffName: expense.staffName,
        forCustomer: expense.forCustomer,
        notes: expense.notes,
      });
  }
  if (!expense) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/daily-expenses/${expense!._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, gstAmount: form.gstType === "gst" ? Number(form.gstAmount) || 0 : 0 }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success("Expense updated");
    onSaved();
    onClose();
  }

  return (
    <ModalDialog
      open={Boolean(expense)}
      onClose={onClose}
      title={`Edit ${expense.expenseNumber}`}
      description={`${MODE_LABEL[expense.mode]} · ₹${num(expense.amount)}. To change the amount, mode or date, delete it and enter it again.`}
    >
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="ee-head">Expense Head</Label>
          <ListSelect
            id="ee-head"
            kind="expense-head"
            required
            value={form.head}
            list={lists["expense-head"]}
            onAdded={reloadLists}
            onChange={(head) => setForm({ ...form, head })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ee-part">Particulars</Label>
          <Textarea id="ee-part" required value={form.particulars} onChange={(e) => setForm({ ...form, particulars: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ee-type">Type</Label>
            <Select id="ee-type" value={form.gstType} onChange={(e) => setForm({ ...form, gstType: e.target.value as "gst" | "non-gst" })}>
              <option value="non-gst">NON GST</option>
              <option value="gst">GST</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ee-gst">GST Amount</Label>
            <Input
              id="ee-gst"
              type="number"
              min={0}
              step="any"
              disabled={form.gstType !== "gst"}
              value={form.gstType === "gst" ? form.gstAmount : ""}
              onChange={(e) => setForm({ ...form, gstAmount: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ee-staff">Staff</Label>
            <Input id="ee-staff" list="dl-expense-staff" value={form.staffName} onChange={(e) => setForm({ ...form, staffName: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ee-cus">For Customer</Label>
            <Input id="ee-cus" list="dl-expense-customers" value={form.forCustomer} onChange={(e) => setForm({ ...form, forCustomer: e.target.value })} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ee-notes">Notes</Label>
          <Input id="ee-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <div className="flex items-center justify-between pt-1">
          <Button type="button" variant="ghost" className="text-red-700" onClick={() => onDelete(expense)}>
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
