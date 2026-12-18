"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Link2, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ListSelect, useLists } from "@/components/ui/list-select";

type RateKey = "agentRate" | "regularRate" | "tfRate" | "customerRate";
const RATES: Array<[RateKey, string]> = [
  ["agentRate", "Agent"],
  ["regularRate", "Regular Customer"],
  ["tfRate", "TF"],
  ["customerRate", "Customer"],
];

interface ProductRow {
  _id: string;
  code: string;
  machine: string;
  name: string;
  uom: string;
  agentRate: number;
  regularRate: number;
  tfRate: number;
  customerRate: number;
  stockItem?: { _id: string; name: string; unit: string } | null;
  stockPerUnit: number;
  isActive: boolean;
  notes: string;
}

interface StockOpt {
  _id: string;
  name: string;
  unit: string;
}

/** File download, not a page. */
const EXPORT_URL = "/api/products/export";
const num = (n: number) => (n ? new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) : "");

const PRODUCT_LISTS = ["machine", "uom"] as const;

export function ProductsClient({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = React.useState<ProductRow[]>([]);
  const [machines, setMachines] = React.useState<string[]>([]);
  const [stockItems, setStockItems] = React.useState<StockOpt[]>([]);
  const [search, setSearch] = React.useState("");
  const [machine, setMachine] = React.useState("all");
  const [showInactive, setShowInactive] = React.useState(false);
  const [missingOnly, setMissingOnly] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [version, setVersion] = React.useState(0);
  const [dialog, setDialog] = React.useState<{ open: boolean; editing: ProductRow | null }>({ open: false, editing: null });
  const [importing, setImporting] = React.useState(false);
  const [linking, setLinking] = React.useState(false);
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  React.useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const p = new URLSearchParams();
        if (search.trim()) p.set("search", search.trim());
        if (machine !== "all") p.set("machine", machine);
        if (showInactive) p.set("includeInactive", "1");
        const res = await fetch(`/api/products?${p.toString()}`);
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setRows(json.products ?? []);
          setMachines(json.machines ?? []);
        } else toast.error(json.error || "Could not load products");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [search, machine, showInactive, version]);

  React.useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/sales/suggestions");
      if (res.ok && !cancelled) setStockItems((await res.json()).stockItems ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [canManage]);

  async function patch(p: ProductRow, body: Record<string, unknown>, quiet = false) {
    const res = await fetch(`/api/products/${p._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json.error || "Could not save");
      return false;
    }
    setRows((rs) => rs.map((r) => (r._id === p._id ? { ...r, ...json.product } : r)));
    if (!quiet) toast.success("Saved");
    return true;
  }

  async function importStarter() {
    if (!window.confirm("Load the 147 products from the rate sheet? Products already in the list are skipped.")) return;
    setImporting(true);
    const res = await fetch("/api/products/import", { method: "POST" });
    setImporting(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Import failed");
    toast.success(`Added ${json.added} product${json.added === 1 ? "" : "s"}${json.skipped ? `, ${json.skipped} already there` : ""}`);
    reload();
  }

  async function autoLinkStock() {
    setLinking(true);
    const res = await fetch("/api/products/auto-link-stock", { method: "POST" });
    setLinking(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Auto-link failed");
    if (json.linked > 0) {
      toast.success(`Linked ${json.linked} product${json.linked === 1 ? "" : "s"} to stock`);
      reload();
    } else {
      toast.info("No matching unlinked products found. Check that Stock items (e.g. 130 GSM, 170 GSM, 300 GSM) exist in Stock.");
    }
  }

  async function remove(p: ProductRow) {
    if (!window.confirm(`Delete ${p.code} · ${p.name}? Past sales keep their product name. To hide it instead, mark it inactive.`)) return;
    const res = await fetch(`/api/products/${p._id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not delete");
    toast.success("Product deleted");
    setDialog({ open: false, editing: null });
    reload();
  }

  // Move down the same rate column with Enter / arrows, like a sheet.
  function onRateKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const col = e.currentTarget.dataset.col;
    const row = Number(e.currentTarget.dataset.row);
    const next = document.querySelector<HTMLInputElement>(`input[data-col="${col}"][data-row="${e.key === "ArrowUp" ? row - 1 : row + 1}"]`);
    if (next) next.focus();
    else e.currentTarget.blur();
  }

  const shown = missingOnly ? rows.filter((r) => RATES.some(([k]) => !r[k])) : rows;
  const missingCount = rows.filter((r) => RATES.some(([k]) => !r[k])).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">Products &amp; Rates</h1>
          <p className="text-sm text-[#5c665e]">
            Rates by customer type. Daily Sales fill the rate from here: Agent → Agent rate, Regular Customer → Regular rate, TF → TF rate,
            everyone else → Customer rate.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <>
              <Button variant="outline" onClick={autoLinkStock} disabled={linking} title="Match unlinked products (like 130 GSM - SS) to Stock items (like 130 GSM)">
                <Link2 className="h-4 w-4" />
                {linking ? "Linking…" : "Auto-link Stock"}
              </Button>
              <Button variant="outline" onClick={importStarter} disabled={importing}>
                <Upload className="h-4 w-4" />
                {importing ? "Loading…" : "Load Starter List"}
              </Button>
            </>
          )}
          <a
            href={EXPORT_URL}
            download
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </a>
          {canManage && (
            <Button onClick={() => setDialog({ open: true, editing: null })}>
              <Plus className="h-4 w-4" />
              New Product
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search product, item code or machine…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-48" value={machine} onChange={(e) => setMachine(e.target.value)} aria-label="Machine">
          <option value="all">All Machines</option>
          {machines.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Select>
        <Button variant={missingOnly ? "default" : "outline"} onClick={() => setMissingOnly((v) => !v)}>
          Rates missing ({missingCount})
        </Button>
        {canManage && (
          <label className="flex items-center gap-1.5 text-sm text-[#465249]">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Show inactive
          </label>
        )}
      </div>

      {canManage && <p className="text-xs text-[#7a837c]">Tip: click a rate and type — Enter saves and moves down the column.</p>}

      <div className="max-h-[70vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white" role="region" aria-label="Products" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-[#0d1f14] text-[10.5px] font-semibold uppercase tracking-wide text-white">
            <tr>
              <th className="px-2.5 py-2.5 text-left">SL</th>
              <th className="px-2.5 py-2.5 text-left">Item Code</th>
              <th className="px-2.5 py-2.5 text-left">Machine</th>
              <th className="px-2.5 py-2.5 text-left">Product Name</th>
              <th className="px-2.5 py-2.5 text-left">UOM</th>
              {RATES.map(([k, label]) => (
                <th key={k} className="px-2.5 py-2.5 text-right">
                  {label} Rate
                </th>
              ))}
              <th className="px-2.5 py-2.5 text-left">Stock Material</th>
              {canManage && <th className="px-2" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-sm text-[#5c665e]">
                  Loading products…
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-sm text-[#5c665e]">
                  {rows.length === 0 && !search && machine === "all" && canManage ? (
                    <span>
                      No products yet.{" "}
                      <button className="font-medium text-[#b85a14] hover:underline" onClick={importStarter}>
                        Load the 147 products from your rate sheet
                      </button>
                    </span>
                  ) : (
                    "No products match."
                  )}
                </td>
              </tr>
            ) : (
              shown.map((p, i) => (
                <tr key={p._id} className={cn("[&>td]:border-b [&>td]:border-[#efece6]", i % 2 ? "bg-[#faf8f4]" : "bg-white", !p.isActive && "opacity-50")}>
                  <td className="px-2.5 py-1.5 text-[#7a837c]">{i + 1}</td>
                  <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-medium">{p.code}</td>
                  <td className="whitespace-nowrap px-2.5 py-1.5">{p.machine}</td>
                  <td className="min-w-[260px] px-2.5 py-1.5 font-medium text-[#0d1f14]">
                    {p.name}
                    {!p.isActive && <span className="ml-1.5 text-[10px] font-normal text-[#7a837c]">(inactive)</span>}
                  </td>
                  <td className="px-2.5 py-1.5">{p.uom}</td>
                  {RATES.map(([k], c) => (
                    <td key={k} className="px-1.5 py-1 text-right">
                      {canManage ? (
                        <input
                          key={`${p._id}-${k}-${p[k]}`}
                          type="number"
                          min={0}
                          step="any"
                          inputMode="decimal"
                          data-col={c}
                          data-row={i}
                          aria-label={`${p.name} ${k}`}
                          defaultValue={p[k] || ""}
                          placeholder="—"
                          className={cn(
                            "h-7 w-24 rounded border bg-transparent px-1.5 text-right tabular-nums outline-none focus:border-[#b85a14] focus:bg-white",
                            p[k] ? "border-transparent hover:border-[#e5e2dc]" : "border-dashed border-amber-300"
                          )}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={onRateKey}
                          onBlur={(e) => {
                            const raw = e.currentTarget.value.trim();
                            const v = raw === "" ? 0 : Number(raw);
                            if (!Number.isFinite(v) || v < 0) {
                              e.currentTarget.value = p[k] ? String(p[k]) : "";
                              return toast.error("Enter a rate of 0 or more");
                            }
                            if (v !== p[k]) patch(p, { [k]: v }, true);
                          }}
                        />
                      ) : (
                        <span className="tabular-nums">{num(p[k]) || "—"}</span>
                      )}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-2 py-1 text-[#5c665e]">
                    {canManage ? (
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`${p.name} stock material`}
                          value={p.stockItem?._id ?? ""}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            patch(p, { stockItemId: nextId || null, stockPerUnit: nextId ? p.stockPerUnit || 1 : 0 }, true);
                          }}
                          className={cn(
                            "h-7 max-w-[165px] rounded border bg-transparent px-1.5 text-xs outline-none focus:border-[#b85a14] focus:bg-white",
                            p.stockItem ? "border-transparent hover:border-[#e5e2dc] text-[#0d1f14]" : "border-dashed border-[#d6d2c8] text-[#7a837c]"
                          )}
                        >
                          <option value="">— None —</option>
                          {stockItems.map((s) => (
                            <option key={s._id} value={s._id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        {p.stockItem && (
                          <input
                            key={`${p._id}-spu-${p.stockPerUnit}`}
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            aria-label={`${p.name} stock per unit`}
                            defaultValue={p.stockPerUnit || 1}
                            title={`Qty per 1 ${p.uom || "unit"} (${p.stockItem.unit})`}
                            className="h-7 w-14 rounded border border-transparent bg-transparent px-1 text-right tabular-nums outline-none hover:border-[#e5e2dc] focus:border-[#b85a14] focus:bg-white"
                            onFocus={(e) => e.currentTarget.select()}
                            onBlur={(e) => {
                              const v = Number(e.currentTarget.value);
                              if (!Number.isFinite(v) || v < 0) {
                                e.currentTarget.value = String(p.stockPerUnit || 1);
                                return toast.error("Enter 0 or more");
                              }
                              if (v !== p.stockPerUnit) patch(p, { stockPerUnit: v }, true);
                            }}
                          />
                        )}
                      </div>
                    ) : p.stockItem ? (
                      `${p.stockItem.name} × ${p.stockPerUnit}`
                    ) : (
                      "—"
                    )}
                  </td>
                  {canManage && (
                    <td className="px-1.5 py-1 text-right">
                      <div className="inline-flex">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setDialog({ open: true, editing: p })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => remove(p)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {canManage && (
        <ProductDialog
          open={dialog.open}
          editing={dialog.editing}
          stockItems={stockItems}
          onClose={() => setDialog({ open: false, editing: null })}
          onSaved={reload}
          onDelete={remove}
        />
      )}
    </div>
  );
}

const blank = {
  code: "",
  machine: "",
  name: "",
  uom: "NOS",
  agentRate: "",
  regularRate: "",
  tfRate: "",
  customerRate: "",
  stockItemId: "",
  stockPerUnit: "",
  isActive: true,
  notes: "",
};

function ProductDialog({
  open,
  editing,
  stockItems,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  editing: ProductRow | null;
  stockItems: StockOpt[];
  onClose: () => void;
  onSaved: () => void;
  onDelete: (p: ProductRow) => void;
}) {
  const { lists, reload: reloadLists } = useLists(PRODUCT_LISTS);
  const [form, setForm] = React.useState(blank);
  const [busy, setBusy] = React.useState(false);
  const [lastKey, setLastKey] = React.useState<string | null>(null);
  const key = open ? editing?._id ?? "new" : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      const s = (n: number) => (n ? String(n) : "");
      setForm(
        editing
          ? {
              code: editing.code,
              machine: editing.machine,
              name: editing.name,
              uom: editing.uom,
              agentRate: s(editing.agentRate),
              regularRate: s(editing.regularRate),
              tfRate: s(editing.tfRate),
              customerRate: s(editing.customerRate),
              stockItemId: editing.stockItem?._id ?? "",
              stockPerUnit: s(editing.stockPerUnit),
              isActive: editing.isActive,
              notes: editing.notes ?? "",
            }
          : blank
      );
    }
  }
  const set = (patch: Partial<typeof blank>) => setForm((f) => ({ ...f, ...patch }));
  const unit = stockItems.find((s) => s._id === form.stockItemId)?.unit;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const body = {
      ...form,
      agentRate: Number(form.agentRate) || 0,
      regularRate: Number(form.regularRate) || 0,
      tfRate: Number(form.tfRate) || 0,
      customerRate: Number(form.customerRate) || 0,
      stockPerUnit: Number(form.stockPerUnit) || 0,
    };
    const res = await fetch(editing ? `/api/products/${editing._id}` : "/api/products", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(json.error || "Could not save");
    toast.success(editing ? "Product updated" : `Added ${json.product?.code ?? ""}`);
    onSaved();
    onClose();
  }

  return (
    <ModalDialog open={open} onClose={onClose} title={editing ? `Edit ${editing.code}` : "New Product"} maxWidthClass="max-w-2xl">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr_0.8fr]">
          <div className="space-y-1.5">
            <Label htmlFor="pr-code">Item Code</Label>
            <Input id="pr-code" placeholder={editing ? "" : "Auto (next SP###)"} value={form.code} onChange={(e) => set({ code: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-machine">Machine / Source</Label>
            <ListSelect
              id="pr-machine"
              kind="machine"
              allowEmpty
              emptyLabel="— None —"
              value={form.machine}
              list={lists.machine}
              onAdded={reloadLists}
              onChange={(machine) => set({ machine })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-uom">UOM</Label>
            <ListSelect id="pr-uom" kind="uom" required value={form.uom} list={lists.uom} onAdded={reloadLists} onChange={(uom) => set({ uom })} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pr-name">Product Name</Label>
          <Input id="pr-name" required placeholder="e.g. 300 GSM - DS - LAMINATION - SS - GLOSS" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          {RATES.map(([k, label]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`pr-${k}`}>{label} Rate</Label>
              <Input
                id={`pr-${k}`}
                type="number"
                min={0}
                step="any"
                placeholder="0.00"
                value={form[k]}
                onChange={(e) => set({ [k]: e.target.value } as Partial<typeof blank>)}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-4 rounded-xl border border-[#e5e2dc] p-3 sm:grid-cols-[1.6fr_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="pr-stock">Stock material used</Label>
            <Select
              id="pr-stock"
              value={form.stockItemId}
              onChange={(e) => set({ stockItemId: e.target.value, stockPerUnit: e.target.value ? form.stockPerUnit || "1" : "" })}
            >
              <option value="">— Doesn&apos;t use stock —</option>
              {stockItems.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-per">
              Per 1 {form.uom || "unit"}
              {unit ? ` (${unit})` : ""}
            </Label>
            <Input
              id="pr-per"
              type="number"
              min={0}
              step="any"
              disabled={!form.stockItemId}
              value={form.stockPerUnit}
              onChange={(e) => set({ stockPerUnit: e.target.value })}
            />
          </div>
          <p className="text-xs text-[#7a837c] sm:col-span-2">Sales of this product reduce this stock automatically (e.g. 300 GSM DS uses 1 sheet of 300 GSM).</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="pr-notes">Notes</Label>
            <Input id="pr-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
          {editing && (
            <label className="flex items-center gap-1.5 pb-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
              Active
            </label>
          )}
        </div>
        <div className="flex items-center justify-between pt-1">
          <div>
            {editing && (
              <Button type="button" variant="ghost" className="text-red-700" onClick={() => onDelete(editing)}>
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save Changes" : "Add Product"}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
