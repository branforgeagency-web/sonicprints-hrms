"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Package, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { cn, formatCurrency } from "@/lib/utils";

type Mode = "cash" | "upi" | "neft";

interface PurchaseRow {
  _id: string;
  purchaseNumber: string;
  date: string;
  supplierName: string;
  particulars: string;
  mode: Mode;
  amount: number;
  gstType: "inclusive" | "exclusive";
  gstAmount: number;
  billNumber: string;
  forCustomer: string;
  remark: string;
  stockLines: Array<{ item: string; itemName: string; unit: string; qty: number; unitCost: number }>;
  paidByName: string;
}

interface Totals {
  count: number;
  total: number;
  cash: number;
  upi: number;
  neft: number;
  gst: number;
  inclusive: number;
}

interface Lookups {
  suppliers: string[];
  stockItems: Array<{ _id: string; name: string; unit: string; currentQty: number }>;
  staff: Array<{ _id: string; name: string }>;
  customers: string[];
}

const MODE_LABEL: Record<Mode, string> = { cash: "Cash - Dr", upi: "UPI - Dr", neft: "NEFT - Dr" };
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const r2 = (n: number) => Math.round(n * 100) / 100;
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

const EMPTY_TOTALS: Totals = { count: 0, total: 0, cash: 0, upi: 0, neft: 0, gst: 0, inclusive: 0 };

export function PurchasesClient({ canManage, currentUserId }: { canManage: boolean; currentUserId: string }) {
  const [preset, setPreset] = React.useState<Preset>("month");
  const [range, setRange] = React.useState(() => presetRange("month")!);
  const [mode, setMode] = React.useState<"all" | Mode>("all");
  const [gstType, setGstType] = React.useState<"all" | "inclusive" | "exclusive">("all");
  const [stock, setStock] = React.useState<"all" | "yes" | "no">("all");
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<PurchaseRow[]>([]);
  const [totals, setTotals] = React.useState<Totals>(EMPTY_TOTALS);
  const [bySupplier, setBySupplier] = React.useState<Array<{ _id: string; total: number; count: number }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [newOpen, setNewOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PurchaseRow | null>(null);
  const [lookups, setLookups] = React.useState<Lookups>({ suppliers: [], stockItems: [], staff: [], customers: [] });
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  const query = React.useMemo(() => {
    const p = new URLSearchParams({ from: range.from, to: range.to, mode, gstType, stock });
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [range, mode, gstType, stock, search]);

  React.useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/purchases?${query}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setRows(json.purchases ?? []);
          setTotals(json.totals ?? EMPTY_TOTALS);
          setBySupplier(json.bySupplier ?? []);
        } else toast.error(json.error || "Could not load purchases");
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
      const [a, b] = await Promise.all([fetch("/api/purchases/suggestions"), fetch("/api/sales/suggestions")]);
      if (cancelled) return;
      const pj = a.ok ? await a.json() : {};
      const sj = b.ok ? await b.json() : {};
      setLookups({
        suppliers: pj.suppliers ?? [],
        stockItems: pj.stockItems ?? [],
        staff: pj.staff ?? [],
        customers: (sj.customers ?? []).map((c: { name: string }) => c.name),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [version]);

  async function remove(p: PurchaseRow) {
    const stockNote = p.stockLines.length
      ? `\n\nThe stock it added will be taken back out: ${p.stockLines.map((l) => `${l.itemName} × ${l.qty}`).join(", ")}.`
      : "";
    if (!window.confirm(`Delete ${p.purchaseNumber}?${stockNote}\n\nThis cannot be undone.`)) return;
    const res = await fetch(`/api/purchases/${p._id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Purchase deleted");
    setEditing(null);
    reload();
  }

  const cards = [
    { label: "Total Purchases", value: totals.total, sub: `${totals.count} entr${totals.count === 1 ? "y" : "ies"}` },
    { label: "Cash", value: totals.cash, sub: "Cash - Dr" },
    { label: "UPI", value: totals.upi, sub: "UPI - Dr" },
    { label: "NEFT", value: totals.neft, sub: "NEFT - Dr" },
    { label: "With GST Bill", value: totals.inclusive, sub: totals.gst ? `GST paid ${formatCurrency(totals.gst)}` : "Inc GST purchases" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Daily Purchases</h1>
          <p className="text-sm text-[#5c665e]">{canManage ? "Everything bought and paid for." : "Purchases you paid for."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/purchases/export?${query}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </a>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" />
            New Purchase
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
          <Input className="pl-9" placeholder="Search particulars, supplier, customer, SL no…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-36" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Payment mode">
          <option value="all">All Modes</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="neft">NEFT</option>
        </Select>
        <Select className="w-36" value={gstType} onChange={(e) => setGstType(e.target.value as typeof gstType)} aria-label="GST">
          <option value="all">Inc &amp; Excl GST</option>
          <option value="inclusive">Inc GST</option>
          <option value="exclusive">Excl GST</option>
        </Select>
        <Select className="w-40" value={stock} onChange={(e) => setStock(e.target.value as typeof stock)} aria-label="Stock">
          <option value="all">All Purchases</option>
          <option value="yes">Added to Stock</option>
          <option value="no">Not Stock</option>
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

      <div className="max-h-[65vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Purchases register" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-[#0d1f14] text-[10.5px] font-semibold uppercase tracking-wide text-white">
            <tr>
              {["SL No", "Date", "Particulars", "Payment Mode", "Amount", "GST", "Remark", "Added to Stock", "Paid By"].map((h) => (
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
                  Loading purchases…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-sm text-[#5c665e]">
                  No purchases for this period.
                </td>
              </tr>
            ) : (
              rows.map((p, i) => (
                <tr key={p._id} className={cn("align-top [&>td]:border-b [&>td]:border-[#efece6]", i % 2 ? "bg-[#faf8f4]" : "bg-white")}>
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono font-medium">{p.purchaseNumber}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{showDate(p.date)}</td>
                  <td className="min-w-[280px] max-w-[460px] px-2.5 py-2">
                    {p.particulars}
                    {(p.forCustomer || p.billNumber) && (
                      <div className="text-[11px] text-[#7a837c]">
                        {[p.forCustomer && `For: ${p.forCustomer}`, p.billNumber && `Bill: ${p.billNumber}`].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{MODE_LABEL[p.mode]}</td>
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums">{num(p.amount)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">
                    {p.gstType === "inclusive" ? "Inc GST" : "Excl GST"}
                    {p.gstAmount > 0 && <div className="text-[11px] text-[#7a837c]">₹{num(p.gstAmount)}</div>}
                  </td>
                  <td className="min-w-[120px] px-2.5 py-2">{p.remark}</td>
                  <td className="min-w-[140px] px-2.5 py-2 text-[11px]">
                    {p.stockLines.length ? (
                      p.stockLines.map((l) => (
                        <div key={l.item} className="text-emerald-700">
                          {l.itemName} +{l.qty} {l.unit}
                        </div>
                      ))
                    ) : (
                      <span className="text-[#9aa29c]">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">{p.paidByName}</td>
                  {canManage && (
                    <td className="px-1.5 py-1 text-right">
                      <div className="inline-flex">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${p.purchaseNumber}`} onClick={() => setEditing(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${p.purchaseNumber}`} title="Delete" onClick={() => remove(p)}>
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
                <td className="px-2.5 py-2.5 text-[11px] font-normal text-[#465249]" colSpan={canManage ? 5 : 4}>
                  Cash {num(totals.cash)} · UPI {num(totals.upi)} · NEFT {num(totals.neft)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {canManage && bySupplier.length > 0 && (
        <div className="rounded-xl border border-[#e5e2dc] bg-white md:max-w-xl">
          <div className="border-b border-[#e5e2dc] px-4 py-2.5 text-sm font-semibold text-[#0d1f14]">Top Suppliers</div>
          <table className="w-full text-sm">
            <tbody>
              {bySupplier.map((s) => (
                <tr key={s._id} className="border-t border-[#efece6] first:border-0">
                  <td className="px-4 py-2">{s._id}</td>
                  <td className="px-4 py-2 text-right text-[#5c665e]">{s.count}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">{formatCurrency(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <datalist id="dl-suppliers">
        {lookups.suppliers.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="dl-purchase-customers">
        {lookups.customers.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <NewPurchaseDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onSaved={reload}
        canManage={canManage}
        currentUserId={currentUserId}
        lookups={lookups}
      />
      <EditPurchaseDialog purchase={editing} onClose={() => setEditing(null)} onSaved={reload} onDelete={remove} />
    </div>
  );
}

// ---------------------------------------------------------------------------

const blank = (staffId: string) => ({
  date: ymd(new Date()),
  supplierName: "",
  particulars: "",
  mode: "upi" as Mode,
  amount: "",
  gstType: "exclusive" as "inclusive" | "exclusive",
  gstAmount: "",
  billNumber: "",
  forCustomer: "",
  remark: "",
  staffId,
});
type Line = { itemId: string; qty: string; unitCost: string };

function NewPurchaseDialog({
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
  lookups: Lookups;
}) {
  const [form, setForm] = React.useState(() => blank(currentUserId));
  const [lines, setLines] = React.useState<Line[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(blank(currentUserId));
      setLines([]);
    }
  }
  const set = (patch: Partial<ReturnType<typeof blank>>) => setForm((f) => ({ ...f, ...patch }));
  const amount = r2(Number(form.amount) || 0);
  const stockValue = r2(lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0));

  function setLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  /** Spread the amount over the stock lines by quantity (handy for one-item bills). */
  function splitAmount() {
    const totalQty = lines.reduce((a, l) => a + (Number(l.qty) || 0), 0);
    if (!amount || !totalQty) return toast.error("Enter the amount and quantities first");
    const per = Math.floor((amount / totalQty) * 100) / 100;
    setLines((ls) => ls.map((l) => ({ ...l, unitCost: String(per) })));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) return toast.error("Enter the amount paid");
    if (lines.some((l) => !l.itemId || !(Number(l.qty) > 0))) return toast.error("Each stock line needs an item and quantity");
    if (stockValue > amount + 0.01) return toast.error("Stock value is more than the amount paid");
    setBusy(true);
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        amount,
        gstAmount: form.gstType === "inclusive" ? Number(form.gstAmount) || 0 : 0,
        staffId: canManage ? form.staffId : undefined,
        stockLines: lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), unitCost: Number(l.unitCost) || 0 })),
      }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(`Saved ${json.purchase?.purchaseNumber ?? ""}`);
    onSaved();
    onClose();
  }

  return (
    <ModalDialog open={open} onClose={onClose} title="New Purchase" description="The SL No is created automatically for the month." maxWidthClass="max-w-3xl">
      <form onSubmit={save} className="space-y-4">

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="pur-date">Date</Label>
            <Input id="pur-date" type="date" required max={ymd(new Date())} value={form.date} onChange={(e) => set({ date: e.target.value })} />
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
            <Label htmlFor="pur-amount">Amount Paid ₹</Label>
            <Input id="pur-amount" type="number" min={0.01} step="any" required inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pur-supplier">Supplier / Shop</Label>
            <Input
              id="pur-supplier"
              list="dl-suppliers"
              placeholder="e.g. Maharani Stickers"
              value={form.supplierName}
              onChange={(e) => {
                const v = e.target.value;
                // Start the particulars with the supplier name, like the sheet.
                const prev = form.supplierName.trim();
                const p = form.particulars;
                const particulars = !p || (prev && p === `${prev} - `) ? (v.trim() ? `${v.trim()} - ` : "") : p;
                set({ supplierName: v, particulars });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pur-customer">For Customer (optional)</Label>
            <Input id="pur-customer" list="dl-purchase-customers" value={form.forCustomer} onChange={(e) => set({ forCustomer: e.target.value })} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pur-particulars">Particulars</Label>
          <Textarea
            id="pur-particulars"
            required
            className="min-h-[60px]"
            placeholder="e.g. Digital India - Vinyl Sticker purchased for Cus - Netcom"
            value={form.particulars}
            onChange={(e) => set({ particulars: e.target.value })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>GST</Label>
            <div className="flex gap-1.5">
              {(["exclusive", "inclusive"] as const).map((g) => (
                <Button key={g} type="button" size="sm" className="flex-1" variant={form.gstType === g ? "default" : "outline"} onClick={() => set({ gstType: g })}>
                  {g === "inclusive" ? "Inc GST (GST bill)" : "Excl GST"}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pur-gst">GST Amount</Label>
            <Input
              id="pur-gst"
              type="number"
              min={0}
              step="any"
              disabled={form.gstType !== "inclusive"}
              placeholder={form.gstType === "inclusive" ? "Optional" : "—"}
              value={form.gstType === "inclusive" ? form.gstAmount : ""}
              onChange={(e) => set({ gstAmount: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pur-bill">Bill No</Label>
            <Input id="pur-bill" value={form.billNumber} onChange={(e) => set({ billNumber: e.target.value })} />
          </div>
        </div>

        {/* Stock */}
        <div className="rounded-xl border border-[#e5e2dc] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-[#0d1f14]">
              <Package className="h-4 w-4 text-[#b85a14]" />
              Add to stock
              <span className="font-normal text-[#7a837c]">(for paper, boards, stickers…)</span>
            </span>
            <div className="flex gap-2">
              {lines.length > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={splitAmount}>
                  Split amount by qty
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, { itemId: "", qty: "", unitCost: "" }])}>
                <Plus className="h-3.5 w-3.5" />
                Stock item
              </Button>
            </div>
          </div>
          {lines.length === 0 ? (
            <p className="text-xs text-[#7a837c]">Not added to stock. Use this for materials you keep in stock.</p>
          ) : (
            <div className="space-y-2">
              {lines.map((l, i) => {
                const item = lookups.stockItems.find((s) => s._id === l.itemId);
                return (
                  <div key={i} className="grid grid-cols-[1fr_100px_120px_32px] items-center gap-2">
                    <Select aria-label={`Stock item ${i + 1}`} value={l.itemId} onChange={(e) => setLine(i, { itemId: e.target.value })}>
                      <option value="">Pick stock item…</option>
                      {lookups.stockItems.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({s.currentQty} {s.unit})
                        </option>
                      ))}
                    </Select>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      placeholder={item ? `Qty (${item.unit})` : "Qty"}
                      aria-label={`Quantity ${i + 1}`}
                      value={l.qty}
                      onChange={(e) => setLine(i, { qty: e.target.value })}
                    />
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Cost / unit"
                      aria-label={`Cost per unit ${i + 1}`}
                      value={l.unitCost}
                      onChange={(e) => setLine(i, { unitCost: e.target.value })}
                    />
                    <Button type="button" size="icon" variant="ghost" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
              <p className={cn("text-xs", stockValue > amount + 0.01 ? "text-red-700" : "text-[#5c665e]")}>
                Stock value ₹{num(stockValue)} of ₹{num(amount)} paid
              </p>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          {canManage ? (
            <div className="space-y-1.5">
              <Label htmlFor="pur-staff">Paid By</Label>
              <Select id="pur-staff" value={form.staffId} onChange={(e) => set({ staffId: e.target.value })}>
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
            <Label htmlFor="pur-remark">Remark</Label>
            <Input id="pur-remark" placeholder="e.g. Bill in the name of Acheivers" value={form.remark} onChange={(e) => set({ remark: e.target.value })} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save Purchase"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

function EditPurchaseDialog({
  purchase,
  onClose,
  onSaved,
  onDelete,
}: {
  purchase: PurchaseRow | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (p: PurchaseRow) => void;
}) {
  const empty = { particulars: "", supplierName: "", gstType: "exclusive" as "inclusive" | "exclusive", gstAmount: "", billNumber: "", forCustomer: "", remark: "" };
  const [form, setForm] = React.useState(empty);
  const [lastId, setLastId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  if ((purchase?._id ?? null) !== lastId) {
    setLastId(purchase?._id ?? null);
    if (purchase)
      setForm({
        particulars: purchase.particulars,
        supplierName: purchase.supplierName,
        gstType: purchase.gstType,
        gstAmount: purchase.gstAmount ? String(purchase.gstAmount) : "",
        billNumber: purchase.billNumber,
        forCustomer: purchase.forCustomer,
        remark: purchase.remark,
      });
  }
  if (!purchase) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/purchases/${purchase!._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, gstAmount: form.gstType === "inclusive" ? Number(form.gstAmount) || 0 : 0 }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success("Purchase updated");
    onSaved();
    onClose();
  }

  return (
    <ModalDialog
      open={Boolean(purchase)}
      onClose={onClose}
      title={`Edit ${purchase.purchaseNumber}`}
      description={`${MODE_LABEL[purchase.mode]} · ₹${num(purchase.amount)}. To change the amount, mode or stock, delete it and enter it again.`}
    >
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="ep-sup">Supplier / Shop</Label>
          <Input id="ep-sup" list="dl-suppliers" value={form.supplierName} onChange={(e) => setForm({ ...form, supplierName: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ep-part">Particulars</Label>
          <Textarea id="ep-part" required value={form.particulars} onChange={(e) => setForm({ ...form, particulars: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="ep-gsttype">GST</Label>
            <Select id="ep-gsttype" value={form.gstType} onChange={(e) => setForm({ ...form, gstType: e.target.value as "inclusive" | "exclusive" })}>
              <option value="exclusive">Excl GST</option>
              <option value="inclusive">Inc GST</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ep-gst">GST Amount</Label>
            <Input
              id="ep-gst"
              type="number"
              min={0}
              step="any"
              disabled={form.gstType !== "inclusive"}
              value={form.gstType === "inclusive" ? form.gstAmount : ""}
              onChange={(e) => setForm({ ...form, gstAmount: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ep-bill">Bill No</Label>
            <Input id="ep-bill" value={form.billNumber} onChange={(e) => setForm({ ...form, billNumber: e.target.value })} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ep-cus">For Customer</Label>
            <Input id="ep-cus" list="dl-purchase-customers" value={form.forCustomer} onChange={(e) => setForm({ ...form, forCustomer: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ep-remark">Remark</Label>
            <Input id="ep-remark" value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} />
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <Button type="button" variant="ghost" className="text-red-700" onClick={() => onDelete(purchase)}>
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
