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
type Category = "customer" | "opening" | "other";

interface PaymentRow {
  _id: string;
  paymentNumber: string;
  date: string;
  category: Category;
  customerName: string;
  customerType: string;
  particulars: string;
  mode: Mode;
  amount: number;
  invoiceMonths: string[];
  reference: string;
  allocations: Array<{ sale: string; saleNumber: string; amount: number }>;
  creditAdded: number;
  notes: string;
  receivedByName: string;
}

interface Totals {
  count: number;
  total: number;
  cash: number;
  upi: number;
  neft: number;
  applied: number;
  credit: number;
}

const MODE_LABEL: Record<Mode, string> = { cash: "Cash - Cr", upi: "UPI - Cr", neft: "NEFT - Cr" };
const CATEGORY_LABEL: Record<Category, string> = { customer: "Customer payment", opening: "Opening balance", other: "Other income" };
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const r2 = (n: number) => Math.round(n * 100) / 100;

function txnText(p: PaymentRow) {
  const d = new Date(p.date);
  const amt = Number.isInteger(p.amount) ? String(p.amount) : p.amount.toFixed(2);
  return `Rs. ${amt} - ${p.paymentNumber} Dated ${pad(d.getUTCDate())}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
}
function monthLabel(months: string[]) {
  const names = months.map((m) => MONTHS_LONG[Number(m.slice(5, 7)) - 1]).filter(Boolean);
  return names.length === 1 ? names[0] : names.map((n) => n.slice(0, 3)).join("/");
}
function showDate(s: string) {
  return new Date(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

type Preset = "today" | "month" | "lastMonth" | "custom";
function presetRange(p: Preset) {
  const now = new Date();
  if (p === "today") return { from: ymd(now), to: ymd(now) };
  if (p === "month") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
  if (p === "lastMonth")
    return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  return null;
}

const EMPTY_TOTALS: Totals = { count: 0, total: 0, cash: 0, upi: 0, neft: 0, applied: 0, credit: 0 };

const PAYMENT_LISTS = ["customer-type"] as const;

export function PaymentsClient({ canManage, currentUserId }: { canManage: boolean; currentUserId: string }) {
  const [preset, setPreset] = React.useState<Preset>("month");
  const [range, setRange] = React.useState(() => presetRange("month")!);
  const [mode, setMode] = React.useState<"all" | Mode>("all");
  const [category, setCategory] = React.useState<"all" | Category>("all");
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<PaymentRow[]>([]);
  const [totals, setTotals] = React.useState<Totals>(EMPTY_TOTALS);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [newOpen, setNewOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PaymentRow | null>(null);
  const [lookups, setLookups] = React.useState<{
    customers: Array<{ name: string; customerType: string }>;
    customerTypes: string[];
    staff: Array<{ _id: string; name: string }>;
  }>({ customers: [], customerTypes: [], staff: [] });
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  const query = React.useMemo(() => {
    const p = new URLSearchParams({ from: range.from, to: range.to, mode, category });
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [range, mode, category, search]);

  React.useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/payments?${query}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setRows(json.payments ?? []);
          setTotals(json.totals ?? EMPTY_TOTALS);
        } else toast.error(json.error || "Could not load payments");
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
        setLookups({ customers: j.customers ?? [], customerTypes: j.customerTypes ?? [], staff: j.staff ?? [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function remove(p: PaymentRow) {
    const effects = [
      p.allocations.length ? `its ₹${num(p.allocations.reduce((a, x) => a + x.amount, 0))} will be taken off ${p.allocations.length} sale(s)` : "",
      p.creditAdded ? `₹${num(p.creditAdded)} credit will be removed from ${p.customerName}` : "",
    ].filter(Boolean);
    if (!window.confirm(`Delete ${p.paymentNumber}?${effects.length ? `\n\nAlso: ${effects.join("; ")}.` : ""}\n\nThis cannot be undone.`)) return;
    const res = await fetch(`/api/payments/${p._id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Payment deleted");
    setEditing(null);
    reload();
  }

  const cards = [
    { label: "Total Received", value: totals.total, sub: `${totals.count} payment${totals.count === 1 ? "" : "s"}` },
    { label: "Cash", value: totals.cash, sub: "Cash - Cr" },
    { label: "UPI", value: totals.upi, sub: "UPI - Cr" },
    { label: "NEFT", value: totals.neft, sub: "NEFT - Cr" },
    { label: "Applied to Sales", value: totals.applied, sub: totals.credit ? `+ ${formatCurrency(totals.credit)} kept as credit` : "Cleared from balances" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Payments Received</h1>
          <p className="text-sm text-[#5c665e]">
            {canManage ? "Every rupee received, with the sales it settles." : "Payments you received."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/payments/export?${query}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </a>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" />
            New Payment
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
          <Input className="pl-9" placeholder="Search particulars, customer, SL no…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-36" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Payment mode">
          <option value="all">All Modes</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="neft">NEFT</option>
        </Select>
        <Select className="w-44" value={category} onChange={(e) => setCategory(e.target.value as typeof category)} aria-label="Type">
          <option value="all">All Types</option>
          {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-[#e5e2dc] bg-white p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-[#5c665e]">{c.label}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#0d1f14]">{formatCurrency(c.value)}</div>
            <div className="text-xs text-[#7a837c]">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="max-h-[65vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Payments register" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-[#0d1f14] text-[10.5px] font-semibold uppercase tracking-wide text-white">
            <tr>
              {["SL No", "Date", "Particulars", "Payment Mode", "Amount", "Transaction", "Invoice Month", "Applied To", "Received By"].map((h) => (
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
                <td colSpan={10} className="py-10 text-center text-sm text-[#5c665e]">
                  Loading payments…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-sm text-[#5c665e]">
                  No payments for this period.
                </td>
              </tr>
            ) : (
              rows.map((p, i) => (
                <tr key={p._id} className={cn("align-top [&>td]:border-b [&>td]:border-[#efece6]", i % 2 ? "bg-[#faf8f4]" : "bg-white")}>
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono font-medium">{p.paymentNumber}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{showDate(p.date)}</td>
                  <td className="min-w-[280px] max-w-[460px] px-2.5 py-2">
                    {p.particulars}
                    {p.category !== "customer" && (
                      <span className="ml-1.5 rounded bg-[#f6f4ef] px-1.5 py-0.5 text-[10px] text-[#5c665e]">{CATEGORY_LABEL[p.category]}</span>
                    )}
                    {p.reference && <div className="text-[11px] text-[#7a837c]">Ref: {p.reference}</div>}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{MODE_LABEL[p.mode]}</td>
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums">{num(p.amount)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-[#5c665e]">{txnText(p)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{monthLabel(p.invoiceMonths)}</td>
                  <td className="min-w-[140px] px-2.5 py-2 text-[11px]">
                    {p.allocations.map((a) => (
                      <div key={a.saleNumber}>
                        {a.saleNumber} · ₹{num(a.amount)}
                      </div>
                    ))}
                    {p.creditAdded > 0 && <div className="text-sky-700">Credit · ₹{num(p.creditAdded)}</div>}
                    {!p.allocations.length && !p.creditAdded && <span className="text-[#9aa29c]">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{p.receivedByName}</td>
                  {canManage && (
                    <td className="px-1.5 py-1 text-right">
                      <div className="inline-flex">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${p.paymentNumber}`} onClick={() => setEditing(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${p.paymentNumber}`} title="Delete" onClick={() => remove(p)}>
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
                  TOTAL · {totals.count} payment{totals.count === 1 ? "" : "s"}
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(totals.total)}</td>
                <td className="px-2.5 py-2.5 text-[11px] font-normal text-[#465249]" colSpan={canManage ? 5 : 4}>
                  Cash {num(totals.cash)} · UPI {num(totals.upi)} · NEFT {num(totals.neft)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <NewPaymentDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onSaved={reload}
        canManage={canManage}
        currentUserId={currentUserId}
        lookups={lookups}
      />
      <EditPaymentDialog payment={editing} onClose={() => setEditing(null)} onSaved={reload} onDelete={remove} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function monthOptions(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  return Array.from({ length: 6 }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    return { value: `${m.getFullYear()}-${pad(m.getMonth() + 1)}`, label: `${MON[m.getMonth()]} ${String(m.getFullYear()).slice(2)}` };
  });
}

interface DueSale {
  _id: string;
  saleNumber: string;
  date: string;
  product: string;
  total: number;
  balance: number;
}

const blank = (staffId: string) => ({
  date: ymd(new Date()),
  category: "customer" as Category,
  customerName: "",
  customerType: "",
  particulars: "",
  mode: "upi" as Mode,
  amount: "",
  reference: "",
  invoiceMonths: [ymd(new Date()).slice(0, 7)],
  notes: "",
  staffId,
  keepRestAsCredit: false,
});

function NewPaymentDialog({
  open,
  onClose,
  onSaved,
  canManage,
  currentUserId,
  lookups,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  canManage: boolean;
  currentUserId: string;
  lookups: { customers: Array<{ name: string; customerType: string }>; customerTypes: string[]; staff: Array<{ _id: string; name: string }> };
}) {
  const { lists, reload: reloadLists } = useLists(PAYMENT_LISTS);
  const [form, setForm] = React.useState(() => blank(currentUserId));
  const [due, setDue] = React.useState<{ name: string; sales: DueSale[]; credit: number } | null>(null);
  const [alloc, setAlloc] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(blank(currentUserId));
      setAlloc({});
      setDue(null);
    }
  }
  const set = (patch: Partial<ReturnType<typeof blank>>) => setForm((f) => ({ ...f, ...patch }));

  // Unpaid sales + credit for the customer
  React.useEffect(() => {
    if (!open || form.category !== "customer") return;
    const name = form.customerName.trim();
    let cancelled = false;
    const t = window.setTimeout(async () => {
      if (!name) {
        if (!cancelled) setDue(null);
        return;
      }
      const res = await fetch(`/api/payments/outstanding?name=${encodeURIComponent(name)}`);
      if (res.ok && !cancelled) {
        const j = await res.json();
        setDue({ name, sales: j.sales ?? [], credit: j.credit ?? 0 });
        setAlloc({});
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [form.customerName, form.category, open]);

  const amount = r2(Number(form.amount) || 0);
  const allocated = r2(Object.values(alloc).reduce((a, v) => a + (Number(v) || 0), 0));
  const rest = r2(amount - allocated);
  const totalDue = r2((due?.sales ?? []).reduce((a, s) => a + s.balance, 0));

  function applyOldestFirst() {
    let left = amount;
    const next: Record<string, string> = {};
    for (const s of due?.sales ?? []) {
      if (left <= 0) break;
      const take = r2(Math.min(left, s.balance));
      next[s._id] = String(take);
      left = r2(left - take);
    }
    setAlloc(next);
  }

  function fillParticulars() {
    const picked = (due?.sales ?? []).filter((s) => Number(alloc[s._id]) > 0);
    const bits = picked.map((s) => `${s.product} (${s.saleNumber})`);
    set({ particulars: `${form.customerName.trim()} - ${bits.length ? bits.join(", ") : "Payment"}` });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) return toast.error("Enter the amount received");
    if (allocated > amount + 0.001) return toast.error("Applied to sales is more than the amount received");
    for (const s of due?.sales ?? []) {
      if ((Number(alloc[s._id]) || 0) > s.balance + 0.001) return toast.error(`${s.saleNumber} has only ₹${num(s.balance)} due`);
    }
    setBusy(true);
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        amount,
        staffId: canManage ? form.staffId : undefined,
        allocations:
          form.category === "customer"
            ? Object.entries(alloc)
                .filter(([, v]) => Number(v) > 0)
                .map(([saleId, v]) => ({ saleId, amount: Number(v) }))
            : [],
        keepRestAsCredit: form.category === "customer" && form.keepRestAsCredit && rest > 0,
      }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(`Saved ${json.payment?.paymentNumber ?? ""}`);
    onSaved();
    onClose();
  }

  const months = monthOptions(form.date);

  return (
    <ModalDialog open={open} onClose={onClose} title="New Payment" description="The SL No is created automatically for the month." maxWidthClass="max-w-3xl">
      <form onSubmit={save} className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
            <Button key={c} type="button" size="sm" variant={form.category === c ? "default" : "outline"} onClick={() => set({ category: c })}>
              {CATEGORY_LABEL[c]}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-date">Date</Label>
            <Input id="pay-date" type="date" required max={ymd(new Date())} value={form.date} onChange={(e) => set({ date: e.target.value })} />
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
            <Label htmlFor="pay-amount">Amount ₹</Label>
            <Input
              id="pay-amount"
              type="number"
              min={0.01}
              step="any"
              required
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set({ amount: e.target.value })}
            />
          </div>
        </div>

        {form.category === "customer" && (
          <>
            <datalist id="dl-pay-customers">
              {lookups.customers.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="pay-customer">Customer / Agent</Label>
                <Input
                  id="pay-customer"
                  required
                  list="dl-pay-customers"
                  value={form.customerName}
                  onChange={(e) => {
                    const known = lookups.customers.find((c) => c.name === e.target.value);
                    set({ customerName: e.target.value, customerType: form.customerType || known?.customerType || "" });
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-ctype">Customer Type</Label>
                <ListSelect
                  id="pay-ctype"
                  kind="customer-type"
                  allowEmpty
                  emptyLabel="— Not set —"
                  value={form.customerType}
                  list={lists["customer-type"]}
                  onAdded={reloadLists}
                  onChange={(customerType) => set({ customerType })}
                />
              </div>
            </div>

            {due && (
              <div className="rounded-xl border border-[#e5e2dc]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e2dc] px-3 py-2 text-sm">
                  <span>
                    <strong>{due.sales.length}</strong> unpaid sale{due.sales.length === 1 ? "" : "s"} · Due{" "}
                    <strong className="text-red-700">₹{num(totalDue)}</strong>
                    {due.credit > 0 && <span className="ml-2 text-sky-700">· Credit ₹{num(due.credit)}</span>}
                  </span>
                  {due.sales.length > 0 && (
                    <Button type="button" size="sm" variant="outline" disabled={amount <= 0} onClick={applyOldestFirst}>
                      Apply oldest first
                    </Button>
                  )}
                </div>
                {due.sales.length > 0 ? (
                  <div className="max-h-52 overflow-auto">
                    <table className="w-full text-xs">
                      <tbody>
                        {due.sales.map((s) => (
                          <tr key={s._id} className="border-b border-[#efece6] last:border-0">
                            <td className="px-3 py-1.5 font-mono">{s.saleNumber}</td>
                            <td className="whitespace-nowrap px-2 py-1.5">{showDate(s.date)}</td>
                            <td className="px-2 py-1.5">{s.product}</td>
                            <td className="whitespace-nowrap px-2 py-1.5 text-right text-red-700">₹{num(s.balance)}</td>
                            <td className="w-28 px-3 py-1">
                              <Input
                                type="number"
                                min={0}
                                step="any"
                                className="h-8 text-right"
                                aria-label={`Apply to ${s.saleNumber}`}
                                placeholder="0"
                                value={alloc[s._id] ?? ""}
                                onChange={(e) => setAlloc((a) => ({ ...a, [s._id]: e.target.value }))}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-3 py-2 text-xs text-[#5c665e]">No unpaid Daily Sales for this name.</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e2dc] bg-[#f6f4ef] px-3 py-2 text-xs">
                  <span>
                    Applied <strong>₹{num(allocated)}</strong> · Not applied{" "}
                    <strong className={rest < 0 ? "text-red-700" : undefined}>₹{num(rest)}</strong>
                  </span>
                  {rest > 0 && (
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={form.keepRestAsCredit} onChange={(e) => set({ keepRestAsCredit: e.target.checked })} />
                      Keep ₹{num(rest)} as customer credit (advance)
                    </label>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="pay-particulars">Particulars</Label>
            {form.category === "customer" && form.customerName && (
              <button type="button" className="text-[11px] text-[#b85a14] hover:underline" onClick={fillParticulars}>
                Fill from selected sales
              </button>
            )}
          </div>
          <Textarea
            id="pay-particulars"
            required
            className="min-h-[60px]"
            placeholder={form.category === "opening" ? "OPENING BALANCE" : "e.g. Print Galaxy - Printing Amount (September month settlement)"}
            value={form.particulars}
            onChange={(e) => set({ particulars: e.target.value })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
          <div className="space-y-1.5">
            <Label>Invoice Month</Label>
            <div className="flex flex-wrap gap-1.5">
              {months.map((m) => {
                const on = form.invoiceMonths.includes(m.value);
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() =>
                      set({
                        invoiceMonths: on
                          ? form.invoiceMonths.filter((x) => x !== m.value).length
                            ? form.invoiceMonths.filter((x) => x !== m.value)
                            : form.invoiceMonths
                          : [...form.invoiceMonths, m.value].sort().reverse(),
                      })
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs",
                      on ? "border-[#0d1f14] bg-[#0d1f14] text-white" : "border-[#d6d2c8] bg-white text-[#465249]"
                    )}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-ref">UPI / NEFT Reference</Label>
            <Input id="pay-ref" placeholder="Optional" value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          {canManage ? (
            <div className="space-y-1.5">
              <Label htmlFor="pay-staff">Received By</Label>
              <Select id="pay-staff" value={form.staffId} onChange={(e) => set({ staffId: e.target.value })}>
                {lookups.staff.map((s) => (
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
            <Label htmlFor="pay-notes">Notes</Label>
            <Input id="pay-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save Payment"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

function EditPaymentDialog({
  payment,
  onClose,
  onSaved,
  onDelete,
}: {
  payment: PaymentRow | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (p: PaymentRow) => void;
}) {
  const [form, setForm] = React.useState({ particulars: "", reference: "", notes: "", invoiceMonths: [] as string[] });
  const [lastId, setLastId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  if ((payment?._id ?? null) !== lastId) {
    setLastId(payment?._id ?? null);
    if (payment)
      setForm({ particulars: payment.particulars, reference: payment.reference, notes: payment.notes, invoiceMonths: payment.invoiceMonths });
  }
  if (!payment) return null;
  const months = monthOptions(payment.date.slice(0, 10));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/payments/${payment!._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success("Payment updated");
    onSaved();
    onClose();
  }

  return (
    <ModalDialog
      open={Boolean(payment)}
      onClose={onClose}
      title={`Edit ${payment.paymentNumber}`}
      description={`${MODE_LABEL[payment.mode]} · ₹${num(payment.amount)}. To change the amount or mode, delete it and enter it again.`}
    >
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="ep-part">Particulars</Label>
          <Textarea id="ep-part" required value={form.particulars} onChange={(e) => setForm({ ...form, particulars: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Invoice Month</Label>
          <div className="flex flex-wrap gap-1.5">
            {months.map((m) => {
              const on = form.invoiceMonths.includes(m.value);
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      invoiceMonths: on
                        ? form.invoiceMonths.filter((x) => x !== m.value).length
                          ? form.invoiceMonths.filter((x) => x !== m.value)
                          : form.invoiceMonths
                        : [...form.invoiceMonths, m.value].sort().reverse(),
                    })
                  }
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs",
                    on ? "border-[#0d1f14] bg-[#0d1f14] text-white" : "border-[#d6d2c8] bg-white text-[#465249]"
                  )}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ep-ref">Reference</Label>
            <Input id="ep-ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ep-notes">Notes</Label>
            <Input id="ep-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <Button type="button" variant="ghost" className="text-red-700" onClick={() => onDelete(payment)}>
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
