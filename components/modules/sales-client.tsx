"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Package, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { cn, formatCurrency } from "@/lib/utils";
import { RowDeleteButton } from "@/components/ui/row-delete-button";
import { ListSelect, useLists } from "@/components/ui/list-select";
import { matchStockItem } from "@/lib/utils/stock-match";

interface SaleRow {
  _id: string;
  saleNumber: string;
  date: string;
  staff: string;
  staffName: string;
  customerType: string;
  customerName: string;
  product: string;
  uom: string;
  qty: number;
  rate: number;
  subTotal: number;
  designingCharges: number;
  cuttingCharges: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  cash: number;
  upi: number;
  neft: number;
  credit: number;
  balance: number;
  stockItem?: string | null;
  stockItemName: string;
  stockUnit: string;
  stockQty: number;
  remarks: string;
  paymentDate?: string | null;
  notes: string;
}

type Totals = Record<
  "qty" | "subTotal" | "designingCharges" | "cuttingCharges" | "gstAmount" | "total" | "cash" | "upi" | "neft" | "credit" | "balance" | "count",
  number
>;

interface SalesData {
  sales: SaleRow[];
  totals: Totals;
  byStaff: Array<{ _id: string; count: number; total: number; balance: number }>;
  byType: Array<{ _id: string; count: number; total: number }>;
}

type RateKey = "agentRate" | "regularRate" | "tfRate" | "customerRate";
interface CatalogProduct {
  code: string;
  name: string;
  uom: string;
  rates: Record<RateKey, number>;
  stockItemId: string;
  stockPerUnit: number;
}

/** Same rule as the server: which rate column a customer type uses. */
function rateKeyFor(customerType: string): RateKey {
  const t = customerType.trim().toLowerCase();
  if (t.includes("agent")) return "agentRate";
  if (t.includes("regular")) return "regularRate";
  if (t === "tf" || t.includes("thought")) return "tfRate";
  return "customerRate";
}
const RATE_LABEL: Record<RateKey, string> = { agentRate: "Agent", regularRate: "Regular", tfRate: "TF", customerRate: "Customer" };

interface Suggestions {
  customerTypes: string[];
  customers: Array<{ name: string; customerType: string }>;
  products: Array<{ name: string; rate: number; uom: string; stockItemId: string; stockPerUnit: number }>;
  stockItems: Array<{ _id: string; name: string; unit: string; currentQty: number }>;
  catalog: CatalogProduct[];
  uoms: string[];
  staff: Array<{ _id: string; name: string }>;
}

const EMPTY_TOTALS: Totals = {
  qty: 0, subTotal: 0, designingCharges: 0, cuttingCharges: 0, gstAmount: 0, total: 0, cash: 0, upi: 0, neft: 0, credit: 0, balance: 0, count: 0,
};
const EMPTY: SalesData = { sales: [], totals: EMPTY_TOTALS, byStaff: [], byType: [] };
const EMPTY_SUGGESTIONS: Suggestions = { customerTypes: [], customers: [], products: [], stockItems: [], catalog: [], uoms: ["NOS"], staff: [] };

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const showDate = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "";

type Preset = "today" | "yesterday" | "month" | "lastMonth" | "custom";
function presetRange(p: Preset): { from: string; to: string } | null {
  const now = new Date();
  if (p === "today") return { from: ymd(now), to: ymd(now) };
  if (p === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { from: ymd(y), to: ymd(y) };
  }
  if (p === "month") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
  if (p === "lastMonth")
    return {
      from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  return null;
}

const SALE_LISTS = ["customer-type", "uom"] as const;
const SALE_FILTER_LISTS = ["customer-type"] as const;

export function SalesClient({ canManage, currentUserId }: { canManage: boolean; currentUserId: string }) {
  const { lists: filterLists } = useLists(SALE_FILTER_LISTS);
  const [preset, setPreset] = React.useState<Preset>("today");
  const [range, setRange] = React.useState(() => presetRange("today")!);
  const [staffId, setStaffId] = React.useState("all");
  const [customerType, setCustomerType] = React.useState("all");
  const [payment, setPayment] = React.useState<"all" | "due" | "paid">("all");
  const [search, setSearch] = React.useState("");
  const [data, setData] = React.useState<SalesData>(EMPTY);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [suggestions, setSuggestions] = React.useState<Suggestions>(EMPTY_SUGGESTIONS);
  const [dialog, setDialog] = React.useState<{ open: boolean; editing: SaleRow | null }>({ open: false, editing: null });
  const [creditsOpen, setCreditsOpen] = React.useState(false);
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  const query = React.useMemo(() => {
    const p = new URLSearchParams({ from: range.from, to: range.to, payment });
    if (staffId !== "all") p.set("staffId", staffId);
    if (customerType !== "all") p.set("customerType", customerType);
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [range, staffId, customerType, payment, search]);

  React.useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/sales?${query}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) setData(json);
        else toast.error(json.error || "Could not load sales");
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
      if (res.ok && !cancelled) setSuggestions(await res.json());
    })();
    return () => {
      cancelled = true;
    };
  }, [version]);

  function choosePreset(p: Preset) {
    setPreset(p);
    const r = presetRange(p);
    if (r) setRange(r);
  }

  async function remove(sale: SaleRow) {
    if (!window.confirm(`Delete sale ${sale.saleNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/sales/${sale._id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Sale deleted");
    setDialog({ open: false, editing: null });
    reload();
  }

  const t = data.totals;
  const cards = [
    { label: "Total Sales", value: formatCurrency(t.total), sub: `${t.count} entr${t.count === 1 ? "y" : "ies"} · GST ${formatCurrency(t.gstAmount)}`, tone: "text-[#0d1f14]" },
    { label: "Cash", value: formatCurrency(t.cash), sub: "Received", tone: "text-emerald-700" },
    { label: "UPI", value: formatCurrency(t.upi), sub: "Received", tone: "text-emerald-700" },
    { label: "NEFT", value: formatCurrency(t.neft), sub: t.credit ? `+ ${formatCurrency(t.credit)} from credit` : "Received", tone: "text-emerald-700" },
    { label: "Balance Due", value: formatCurrency(t.balance), sub: "Not yet collected", tone: t.balance > 0 ? "text-red-700" : "text-[#0d1f14]" },
  ];

  const headers: Array<[string, string?]> = [
    ["SL No"], ["Date"], ["By Staff"], ["Customer Type"], ["Customer Name"], ["Product"], ["UOM"],
    ["Qty", "r"], ["Rate", "r"], ["Sub Total", "r"], ["Designing", "r"], ["Cutting", "r"], ["GST", "r"],
    ["Total", "r"], ["Cash", "r"], ["UPI", "r"], ["NEFT", "r"], ["Credit", "r"], ["Balance", "r"], ["Stock Used"], ["Remarks"], ["Payment Date"], ["Notes"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Daily Sales Report</h1>
          <p className="text-sm text-[#5c665e]">
            {canManage ? "All sales entered by staff, with payments and balances." : "Your sales entries."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <Button variant="outline" onClick={() => setCreditsOpen(true)}>
              <Wallet className="h-4 w-4" />
              Customer Credits
            </Button>
          )}
          <a
            href={`/api/sales/export?${query}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </a>
          <Button onClick={() => setDialog({ open: true, editing: null })}>
            <Plus className="h-4 w-4" />
            New Sale
          </Button>
        </div>
      </div>

      {/* Date range */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          ["today", "Today"],
          ["yesterday", "Yesterday"],
          ["month", "This Month"],
          ["lastMonth", "Last Month"],
          ["custom", "Custom"],
        ] as const).map(([p, label]) => (
          <Button key={p} size="sm" variant={preset === p ? "default" : "outline"} onClick={() => choosePreset(p)}>
            {label}
          </Button>
        ))}
        <div className="flex items-center gap-1.5">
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
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search customer, product, SL no or remarks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canManage && (
          <Select className="w-44" value={staffId} onChange={(e) => setStaffId(e.target.value)} aria-label="Filter by staff">
            <option value="all">All Staff</option>
            {suggestions.staff.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
        <Select className="w-48" value={customerType} onChange={(e) => setCustomerType(e.target.value)} aria-label="Filter by customer type">
          <option value="all">All Customer Types</option>
          {(filterLists["customer-type"]?.options ?? []).map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        <Select className="w-40" value={payment} onChange={(e) => setPayment(e.target.value as typeof payment)} aria-label="Payment status">
          <option value="all">All Payments</option>
          <option value="due">Balance Due</option>
          <option value="paid">Fully Paid</option>
        </Select>
      </div>

      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-[#e5e2dc] bg-white p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-[#5c665e]">{c.label}</div>
            <div className={cn("mt-1 text-xl font-bold tabular-nums", c.tone)}>{c.value}</div>
            <div className="text-xs text-[#7a837c]">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Register */}
      <div className="max-h-[65vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Sales register" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-[#0d1f14] text-[10.5px] font-semibold uppercase tracking-wide text-white">
            <tr>
              {headers.map(([h, align]) => (
                <th key={h} className={cn("whitespace-nowrap px-2.5 py-2.5", align === "r" ? "text-right" : "text-left")}>
                  {h}
                </th>
              ))}
              {canManage && <th className="px-2.5 py-2.5" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {loading && data.sales.length === 0 ? (
              <tr>
                <td colSpan={24} className="py-10 text-center text-sm text-[#5c665e]">
                  Loading sales…
                </td>
              </tr>
            ) : data.sales.length === 0 ? (
              <tr>
                <td colSpan={24} className="py-10 text-center text-sm text-[#5c665e]">
                  No sales for this period.
                </td>
              </tr>
            ) : (
              data.sales.map((s, i) => (
                <tr key={s._id} className={cn("[&>td]:border-b [&>td]:border-[#efece6]", i % 2 ? "bg-[#faf8f4]" : "bg-white")}>
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono font-medium">{s.saleNumber}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{showDate(s.date)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{s.staffName}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{s.customerType}</td>
                  <td className="min-w-[150px] px-2.5 py-2 font-medium text-[#0d1f14]">{s.customerName}</td>
                  <td className="min-w-[180px] px-2.5 py-2">{s.product}</td>
                  <td className="px-2.5 py-2">{s.uom}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{s.qty}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.rate)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.subTotal)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.designingCharges)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.cuttingCharges)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right tabular-nums">
                    {s.gstRate ? `${num(s.gstAmount)} (${s.gstRate}%)` : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums">{num(s.total)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.cash)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.upi)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{num(s.neft)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-sky-700">{s.credit ? num(s.credit) : "—"}</td>
                  <td className={cn("px-2.5 py-2 text-right font-semibold tabular-nums", s.balance > 0 ? "text-red-700" : "text-emerald-700")}>
                    {num(s.balance)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-[#5c665e]">
                    {s.stockItemName ? `${s.stockItemName} × ${s.stockQty} ${s.stockUnit}` : "—"}
                  </td>
                  <td className="min-w-[120px] px-2.5 py-2">{s.remarks}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">{showDate(s.paymentDate)}</td>
                  <td className="min-w-[140px] px-2.5 py-2 text-[#5c665e]">{s.notes}</td>
                  {canManage && (
                    <td className="px-1.5 py-1 text-right">
                      <div className="inline-flex">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${s.saleNumber}`} onClick={() => setDialog({ open: true, editing: s })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${s.saleNumber}`} title="Delete" onClick={() => remove(s)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
          {data.sales.length > 0 && (
            <tfoot className="sticky bottom-0 z-[2] bg-[#eef3ef] font-semibold text-[#0d1f14]">
              <tr className="[&>td]:border-t [&>td]:border-[#d6d2c8]">
                <td className="px-2.5 py-2.5" colSpan={7}>
                  TOTAL · {t.count} entr{t.count === 1 ? "y" : "ies"}
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{t.qty}</td>
                <td />
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.subTotal)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.designingCharges)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.cuttingCharges)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.gstAmount)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.total)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.cash)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.upi)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{num(t.neft)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums text-sky-700">{num(t.credit)}</td>
                <td className={cn("px-2.5 py-2.5 text-right tabular-nums", t.balance > 0 && "text-red-700")}>{num(t.balance)}</td>
                <td colSpan={canManage ? 5 : 4} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Breakdowns */}
      {data.sales.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {canManage && (
            <Breakdown
              title="By Staff"
              rows={data.byStaff.map((r) => [r._id || "—", r.count, r.total, r.balance])}
              columns={["Staff", "Entries", "Sales", "Balance"]}
            />
          )}
          <Breakdown
            title="By Customer Type"
            rows={data.byType.map((r) => [r._id || "Not set", r.count, r.total])}
            columns={["Customer Type", "Entries", "Sales"]}
          />
        </div>
      )}

      <SaleDialog
        open={dialog.open}
        editing={dialog.editing}
        canManage={canManage}
        currentUserId={currentUserId}
        suggestions={suggestions}
        onClose={() => setDialog({ open: false, editing: null })}
        onSaved={reload}
        onDelete={remove}
      />

      {canManage && (
        <CreditsDialog
          open={creditsOpen}
          onClose={() => setCreditsOpen(false)}
          customers={suggestions.customers}
        />
      )}
    </div>
  );
}

function Breakdown({ title, columns, rows }: { title: string; columns: string[]; rows: Array<Array<string | number>> }) {
  return (
    <div className="rounded-xl border border-[#e5e2dc] bg-white">
      <div className="border-b border-[#e5e2dc] px-4 py-2.5 text-sm font-semibold text-[#0d1f14]">{title}</div>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase text-[#5c665e]">
          <tr>
            {columns.map((c, i) => (
              <th key={c} className={cn("px-4 py-2 font-medium", i === 0 ? "text-left" : "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-[#efece6]">
              {r.map((v, j) => (
                <td key={j} className={cn("px-4 py-2", j === 0 ? "text-left" : "text-right tabular-nums", j === 3 && Number(v) > 0 && "text-red-700")}>
                  {j >= 2 ? formatCurrency(Number(v)) : v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------

const blankForm = (staffId: string) => ({
  date: ymd(new Date()),
  staffId,
  customerType: "",
  customerName: "",
  product: "",
  uom: "NOS",
  qty: "1",
  rate: "",
  designingCharges: "",
  cuttingCharges: "",
  gstRate: "0",
  cash: "",
  upi: "",
  neft: "",
  credit: "",
  stockItemId: "",
  stockPerUnit: "",
  remarks: "",
  paymentDate: "",
  notes: "",
});
type FormState = ReturnType<typeof blankForm>;

const r2 = (n: number) => Math.round(n * 100) / 100;
const n0 = (s: string) => Number(s) || 0;

function SaleDialog({
  open,
  editing,
  canManage,
  currentUserId,
  suggestions,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  editing: SaleRow | null;
  canManage: boolean;
  currentUserId: string;
  suggestions: Suggestions;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (s: SaleRow) => void;
}) {
  const { lists, reload: reloadLists } = useLists(SALE_LISTS);
  const [form, setForm] = React.useState<FormState>(() => blankForm(currentUserId));
  const [busy, setBusy] = React.useState(false);
  const [lastKey, setLastKey] = React.useState<string | null>(null);
  const key = open ? editing?._id ?? "new" : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      const s = (v: number) => (v ? String(v) : "");
      setForm(
        editing
          ? {
              date: editing.date.slice(0, 10),
              staffId: editing.staff,
              customerType: editing.customerType,
              customerName: editing.customerName,
              product: editing.product,
              uom: editing.uom,
              qty: String(editing.qty),
              rate: String(editing.rate),
              designingCharges: s(editing.designingCharges),
              cuttingCharges: s(editing.cuttingCharges),
              gstRate: String(editing.gstRate),
              cash: s(editing.cash),
              upi: s(editing.upi),
              neft: s(editing.neft),
              credit: s(editing.credit ?? 0),
              stockItemId: editing.stockItem ?? "",
              stockPerUnit: editing.stockItem && editing.qty ? String(Math.round((editing.stockQty / editing.qty) * 1000) / 1000) : "",
              remarks: editing.remarks,
              paymentDate: editing.paymentDate ? editing.paymentDate.slice(0, 10) : "",
              notes: editing.notes,
            }
          : blankForm(currentUserId)
      );
    }
  }
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  // Live totals (the server recalculates the same way).
  const subTotal = r2(n0(form.qty) * n0(form.rate));
  const taxable = r2(subTotal + n0(form.designingCharges) + n0(form.cuttingCharges));
  const gst = r2((taxable * n0(form.gstRate)) / 100);
  const total = r2(taxable + gst);
  const paid = r2(n0(form.cash) + n0(form.upi) + n0(form.neft) + n0(form.credit));
  const balance = r2(total - paid);
  const stockItem = suggestions.stockItems.find((i) => i._id === form.stockItemId);
  const stockQty = form.stockItemId ? Math.round(n0(form.qty) * n0(form.stockPerUnit) * 1000) / 1000 : 0;

  // Credit available for this customer (looked up as the name is typed).
  const [creditInfo, setCreditInfo] = React.useState<{ name: string; balance: number } | null>(null);
  React.useEffect(() => {
    if (!open) return;
    const name = form.customerName.trim();
    let cancelled = false;
    const t = window.setTimeout(async () => {
      if (!name) {
        if (!cancelled) setCreditInfo(null);
        return;
      }
      const res = await fetch(`/api/sales/credit?name=${encodeURIComponent(name)}`);
      if (res.ok && !cancelled) setCreditInfo({ name, balance: (await res.json()).balance ?? 0 });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [form.customerName, open]);
  // When editing, the credit already used by this sale is available again.
  const sameCustomer = editing && editing.customerName.trim().toUpperCase() === form.customerName.trim().toUpperCase();
  const availableCredit = r2((creditInfo?.balance ?? 0) + (sameCustomer ? editing!.credit ?? 0 : 0));

  function payRest(field: "cash" | "upi" | "neft") {
    const others = paid - n0(form[field]);
    set({ [field]: String(r2(Math.max(0, total - others))), paymentDate: form.paymentDate || ymd(new Date()) });
  }

  async function save(addAnother: boolean) {
    if (balance < 0) return toast.error("Payments are more than the total.");
    setBusy(true);
    if (n0(form.credit) > availableCredit + 0.001) return toast.error(`Only ₹${num(availableCredit)} credit is available.`);
    const { stockPerUnit, ...rest } = form;
    void stockPerUnit;
    const body = {
      ...rest,
      staffId: canManage ? form.staffId : undefined,
      paymentDate: form.paymentDate || null,
      stockItemId: form.stockItemId || "",
      stockQty,
    };
    const res = await fetch(editing ? `/api/sales/${editing._id}` : "/api/sales", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(editing ? "Sale updated" : `Saved ${json.sale?.saleNumber ?? ""}`);
    onSaved();
    if (addAnother) {
      // Keep the customer and date for the next product line.
      setForm((f) => ({ ...blankForm(f.staffId), date: f.date, customerType: f.customerType, customerName: f.customerName }));
    } else onClose();
  }

  const field = (id: keyof FormState, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`sale-${id}`}>{label}</Label>
      <Input id={`sale-${id}`} value={form[id]} onChange={(e) => set({ [id]: e.target.value } as Partial<FormState>)} {...props} />
    </div>
  );
  const money = { type: "number", min: 0, step: "any", inputMode: "decimal" as const, placeholder: "0.00" };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${editing.saleNumber}` : "New Sale"}
      description={editing ? "Update the sale or record a payment received later." : "The SL No is created automatically."}
      maxWidthClass="max-w-3xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="space-y-5"
      >
        <datalist id="dl-customers">
          {suggestions.customers.map((c) => (
            <option key={c.name} value={c.name} />
          ))}
        </datalist>

        <div className="grid gap-4 sm:grid-cols-3">
          {field("date", "Date", { type: "date", required: true, max: ymd(new Date()) })}
          {canManage ? (
            <div className="space-y-1.5">
              <Label htmlFor="sale-staff">By Staff</Label>
              <Select id="sale-staff" value={form.staffId} onChange={(e) => set({ staffId: e.target.value })}>
                {suggestions.staff.map((s) => (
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
            <Label htmlFor="sale-customerType">Customer Type</Label>
            <ListSelect
              id="sale-customerType"
              kind="customer-type"
              value={form.customerType}
              list={lists["customer-type"]}
              onAdded={reloadLists}
              onChange={(customerType) => {
                const listed = suggestions.catalog.find((p) => p.name.toUpperCase() === form.product.trim().toUpperCase());
                const oldRate = listed?.rates[rateKeyFor(form.customerType)];
                const newRate = listed?.rates[rateKeyFor(customerType)];
                // Re-price only if the rate still matches the old list rate (not typed by hand).
                const reprice = listed && newRate && (!form.rate || Number(form.rate) === oldRate);
                set({ customerType, ...(reprice ? { rate: String(newRate) } : {}) });
              }}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sale-customerName">Customer Name</Label>
            <Input
              id="sale-customerName"
              required
              list="dl-customers"
              value={form.customerName}
              onChange={(e) => {
                const name = e.target.value;
                const known = suggestions.customers.find((c) => c.name === name);
                set({ customerName: name, ...(known && !form.customerType ? { customerType: known.customerType } : {}) });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sale-product">Product</Label>
            <Select
              id="sale-product"
              required
              value={form.product}
              onChange={(e) => {
                const name = e.target.value;
                const listed = suggestions.catalog.find((p) => p.name.toUpperCase() === name.trim().toUpperCase());
                if (listed) {
                  const listRate = listed.rates[rateKeyFor(form.customerType)];
                  const matched = !listed.stockItemId ? matchStockItem(listed.name, suggestions.stockItems) : null;
                  const nextStockId = listed.stockItemId || matched?._id || "";
                  const nextPerUnit = listed.stockItemId ? String(listed.stockPerUnit || 1) : matched ? "1" : "";
                  set({
                    product: listed.name,
                    uom: listed.uom || form.uom,
                    ...(listRate > 0 ? { rate: String(listRate) } : {}),
                    stockItemId: nextStockId,
                    stockPerUnit: nextPerUnit,
                  });
                  return;
                }
                const known = suggestions.products.find((p) => p.name === name);
                const matched = !(known?.stockItemId) ? matchStockItem(name, suggestions.stockItems) : null;
                set({
                  product: name,
                  ...(known
                    ? {
                        rate: form.rate || String(known.rate),
                        uom: known.uom || form.uom,
                        // Remembered material for this product, or auto-matched by GSM/material.
                        ...(known.stockItemId && !form.stockItemId
                          ? { stockItemId: known.stockItemId, stockPerUnit: String(known.stockPerUnit || 1) }
                          : matched && !form.stockItemId
                            ? { stockItemId: matched._id, stockPerUnit: "1" }
                            : {}),
                      }
                    : matched
                      ? { stockItemId: matched._id, stockPerUnit: form.stockPerUnit || "1" }
                      : { stockItemId: "", stockPerUnit: "" }),
                });
              }}
            >
              <option value="">Select product…</option>
              {form.product &&
                !suggestions.catalog.some((p) => p.name === form.product) &&
                !suggestions.products.some((p) => p.name === form.product) && (
                  <option value={form.product}>{form.product}</option>
                )}
              {suggestions.catalog.map((p) => (
                <option key={`c-${p.code}`} value={p.name}>
                  {p.name} ({p.code})
                </option>
              ))}
              {suggestions.products
                .filter((p) => !suggestions.catalog.some((c) => c.name.toUpperCase() === p.name.toUpperCase()))
                .map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-6">
          <div className="space-y-1.5">
            <Label htmlFor="sale-uom">UOM</Label>
            <ListSelect id="sale-uom" kind="uom" value={form.uom} list={lists.uom} onAdded={reloadLists} onChange={(uom) => set({ uom })} />
          </div>
          {field("qty", "Qty", { ...money, required: true, placeholder: "1" })}
          <div className="space-y-1.5">
            <Label htmlFor="sale-rate">Rate</Label>
            <Input id="sale-rate" value={form.rate} onChange={(e) => set({ rate: e.target.value })} {...money} required />
            {(() => {
              const listed = suggestions.catalog.find((p) => p.name.toUpperCase() === form.product.trim().toUpperCase());
              if (!listed) return null;
              const k = rateKeyFor(form.customerType);
              const r = listed.rates[k];
              return (
                <p className={cn("text-[11px]", r ? (Number(form.rate) === r ? "text-emerald-700" : "text-amber-700") : "text-[#7a837c]")}>
                  {listed.code} · {RATE_LABEL[k]} rate {r ? num(r) : "not set"}
                </p>
              );
            })()}
          </div>
          {field("designingCharges", "Designing", money)}
          {field("cuttingCharges", "Cutting", money)}
          <div className="space-y-1.5">
            <Label htmlFor="sale-gst">GST</Label>
            <Select id="sale-gst" value={form.gstRate} onChange={(e) => set({ gstRate: e.target.value })}>
              {[0, 5, 12, 18, 28].map((g) => (
                <option key={g} value={g}>
                  {g === 0 ? "No GST" : `${g}%`}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e2dc] p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-[#0d1f14]">
            <Package className="h-4 w-4 text-[#b85a14]" />
            Material used from stock
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_140px_1fr] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="sale-stock">Stock item</Label>
              <Select
                id="sale-stock"
                value={form.stockItemId}
                onChange={(e) => set({ stockItemId: e.target.value, stockPerUnit: e.target.value ? form.stockPerUnit || "1" : "" })}
              >
                <option value="">— Don&apos;t reduce stock —</option>
                {suggestions.stockItems.map((i) => (
                  <option key={i._id} value={i._id}>
                    {i.name} ({i.currentQty} {i.unit} left)
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sale-perunit">Per 1 {form.uom || "unit"}</Label>
              <Input
                id="sale-perunit"
                type="number"
                min={0}
                step="any"
                disabled={!form.stockItemId}
                value={form.stockPerUnit}
                onChange={(e) => set({ stockPerUnit: e.target.value })}
              />
            </div>
            <div className="pb-2 text-sm">
              {stockItem ? (
                <span className={cn(stockQty > stockItem.currentQty + (editing?.stockItem === stockItem._id ? editing.stockQty : 0) && "text-red-700")}>
                  Will use <strong>{stockQty}</strong> {stockItem.unit} ({stockItem.currentQty} left)
                </span>
              ) : (
                <span className="text-[#7a837c]">Pick the paper/material this sale uses. It&apos;s remembered for the product.</span>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-2 rounded-xl bg-[#f6f4ef] p-4 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-[#5c665e]">Sub Total</div>
            <div className="font-semibold tabular-nums">{num(subTotal)}</div>
          </div>
          <div>
            <div className="text-xs text-[#5c665e]">GST</div>
            <div className="font-semibold tabular-nums">{num(gst)}</div>
          </div>
          <div>
            <div className="text-xs text-[#5c665e]">Total</div>
            <div className="text-lg font-bold tabular-nums text-[#0d1f14]">{num(total)}</div>
          </div>
          <div>
            <div className="text-xs text-[#5c665e]">Balance</div>
            <div className={cn("text-lg font-bold tabular-nums", balance > 0 ? "text-red-700" : balance < 0 ? "text-red-700" : "text-emerald-700")}>
              {num(balance)}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-5">
          {(["cash", "upi", "neft"] as const).map((k) => (
            <div key={k} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={`sale-${k}`}>{k.toUpperCase()}</Label>
                {balance > 0 && (
                  <button type="button" className="text-[11px] text-[#b85a14] hover:underline" onClick={() => payRest(k)}>
                    Pay balance
                  </button>
                )}
              </div>
              <Input id={`sale-${k}`} value={form[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<FormState>)} {...money} />
            </div>
          ))}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="sale-credit">CREDIT</Label>
              {availableCredit > 0 && balance > 0 && (
                <button
                  type="button"
                  className="text-[11px] text-[#b85a14] hover:underline"
                  onClick={() => {
                    const others = paid - n0(form.credit);
                    set({ credit: String(r2(Math.min(availableCredit, Math.max(0, total - others)))) });
                  }}
                >
                  Use credit
                </button>
              )}
            </div>
            <Input
              id="sale-credit"
              {...money}
              disabled={availableCredit <= 0 && !n0(form.credit)}
              value={form.credit}
              onChange={(e) => set({ credit: e.target.value })}
            />
            <p className={cn("text-[11px]", availableCredit > 0 ? "text-sky-700" : "text-[#7a837c]")}>
              {availableCredit > 0 ? `Available: ₹${num(availableCredit)}` : "No credit"}
            </p>
          </div>
          {field("paymentDate", "Payment Date", { type: "date", max: ymd(new Date()) })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {field("remarks", "Remarks", { placeholder: "e.g. NEFT PAID, NOT PAID" })}
          <div className="space-y-1.5">
            <Label htmlFor="sale-notes">Notes</Label>
            <Textarea id="sale-notes" className="min-h-[40px]" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            {editing && (
              <Button type="button" variant="ghost" className="text-red-700" onClick={() => onDelete(editing)}>
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            {!editing && (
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
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save Changes" : "Save Sale"}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

// ---------------------------------------------------------------------------
// Customer credits (Admin / Manager)
// ---------------------------------------------------------------------------

interface CreditAccountRow {
  _id: string;
  name: string;
  customerType: string;
  balance: number;
  updatedAt: string;
}
interface CreditTxn {
  _id: string;
  type: "added" | "used" | "refunded" | "adjusted";
  amount: number;
  balanceAfter: number;
  saleNumber: string;
  note: string;
  createdAt: string;
  createdBy?: { name: string } | null;
}

function CreditsDialog({
  open,
  onClose,
  customers,
}: {
  open: boolean;
  onClose: () => void;
  customers: Array<{ name: string; customerType: string }>;
}) {
  const { lists, reload: reloadLists } = useLists(SALE_FILTER_LISTS);
  const [accounts, setAccounts] = React.useState<CreditAccountRow[]>([]);
  const [version, setVersion] = React.useState(0);
  const [form, setForm] = React.useState({ name: "", customerType: "", amount: "", note: "", mode: "add" as "add" | "reduce" });
  const [busy, setBusy] = React.useState(false);
  const [history, setHistory] = React.useState<{ account: CreditAccountRow; rows: CreditTxn[] } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/credits");
      if (res.ok && !cancelled) setAccounts((await res.json()).accounts ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, version]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const amount = n0(form.amount);
    if (amount <= 0) return toast.error("Enter an amount greater than 0");
    setBusy(true);
    const res = await fetch("/api/credits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        customerType: form.customerType,
        amount: form.mode === "add" ? amount : -amount,
        note: form.note,
      }),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(form.mode === "add" ? "Credit added" : "Credit reduced");
    setForm({ name: "", customerType: "", amount: "", note: "", mode: form.mode });
    setVersion((v) => v + 1);
  }

  async function openHistory(account: CreditAccountRow) {
    const res = await fetch(`/api/credits/${account._id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not load history");
    setHistory({ account, rows: json.history ?? [] });
  }

  const totalCredit = accounts.reduce((a, c) => a + c.balance, 0);

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setHistory(null);
        onClose();
      }}
      title={history ? `Credit history — ${history.account.name}` : "Customer Credits"}
      description={
        history
          ? `Current balance ₹${num(history.account.balance)}`
          : `Credit given to customers and agents. Outstanding total: ₹${num(totalCredit)}`
      }
      maxWidthClass="max-w-3xl"
    >
      {history ? (
        <div className="space-y-3">
          <div className="max-h-[55vh] overflow-auto rounded-lg border border-[#e5e2dc]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#f6f4ef] text-xs uppercase text-[#5c665e]">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">What</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {history.rows.map((r) => (
                  <tr key={r._id} className="border-t border-[#efece6]">
                    <td className="whitespace-nowrap px-3 py-2">
                      {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </td>
                    <td className="px-3 py-2">
                      <span className="capitalize">{r.type}</span>
                      {r.saleNumber ? ` · ${r.saleNumber}` : ""}
                      <div className="text-xs text-[#7a837c]">
                        {r.note}
                        {r.createdBy?.name ? ` — ${r.createdBy.name}` : ""}
                      </div>
                    </td>
                    <td className={cn("px-3 py-2 text-right tabular-nums", r.amount < 0 ? "text-red-700" : "text-emerald-700")}>
                      {r.amount > 0 ? "+" : ""}
                      {num(r.amount)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(r.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setHistory(null)}>
              Back
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={save} className="space-y-3 rounded-xl border border-[#e5e2dc] p-3">
            <div className="flex gap-1.5">
              {(["add", "reduce"] as const).map((m) => (
                <Button key={m} type="button" size="sm" variant={form.mode === m ? "default" : "outline"} onClick={() => setForm({ ...form, mode: m })}>
                  {m === "add" ? "Give Credit" : "Reduce Credit"}
                </Button>
              ))}
            </div>
            <datalist id="dl-credit-customers">
              {customers.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
            <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_0.8fr]">
              <Input
                required
                list="dl-credit-customers"
                placeholder="Customer / agent name"
                aria-label="Customer name"
                value={form.name}
                onChange={(e) => {
                  const known = customers.find((c) => c.name === e.target.value);
                  setForm({ ...form, name: e.target.value, customerType: form.customerType || known?.customerType || "" });
                }}
              />
              <ListSelect
                kind="customer-type"
                aria-label="Customer type"
                placeholder="Customer type"
                value={form.customerType}
                list={lists["customer-type"]}
                onAdded={reloadLists}
                onChange={(customerType) => setForm({ ...form, customerType })}
              />
              <Input
                required
                type="number"
                min={0}
                step="any"
                placeholder="Amount ₹"
                aria-label="Amount"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <Input
                required
                minLength={2}
                placeholder="Note, e.g. Advance received / Agent commission Oct"
                aria-label="Note"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : form.mode === "add" ? "Add" : "Reduce"}
              </Button>
            </div>
          </form>

          <div className="max-h-[45vh] overflow-auto rounded-lg border border-[#e5e2dc]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#f6f4ef] text-xs uppercase text-[#5c665e]">
                <tr>
                  <th className="px-3 py-2 text-left">Customer</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                  <th className="px-3 py-2" aria-label="History" />
                </tr>
              </thead>
              <tbody>
                {accounts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-[#5c665e]">
                      No credits given yet.
                    </td>
                  </tr>
                ) : (
                  accounts.map((a) => (
                    <tr key={a._id} className="border-t border-[#efece6]">
                      <td className="px-3 py-2 font-medium">{a.name}</td>
                      <td className="px-3 py-2 text-[#5c665e]">{a.customerType || "—"}</td>
                      <td className={cn("px-3 py-2 text-right font-semibold tabular-nums", a.balance > 0 ? "text-sky-700" : "text-[#7a837c]")}>
                        ₹{num(a.balance)}
                      </td>
                      <td className="px-3 py-2 text-right">
<div className="inline-flex items-center">
                          <Button size="sm" variant="ghost" onClick={() => openHistory(a)}>
                            History
                          </Button>
                          <RowDeleteButton
                            url={`/api/credits/${a._id}`}
                            label={`credit account of ${a.name}`}
                            extraWarning="Its credit history is deleted too. Only possible when the balance is ₹0."
                            disabled={a.balance > 0}
                            onDeleted={() => setVersion((v) => v + 1)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
