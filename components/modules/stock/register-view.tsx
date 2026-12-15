"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Download, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatQty, sendJson, useApi, type StockOptionRow } from "@/components/modules/stock/types";
import { Loader } from "@/components/ui/loader";

type Kind = "used" | "waste" | "purchased";

interface RegisterDay {
  used: number;
  waste: number;
  purchased: number;
  adjusted: number;
}

interface RegisterItem {
  _id: string;
  sku: string;
  name: string;
  unit: string;
  category: string;
  reorderLevel: number;
  isActive: boolean;
  opening: number;
  days: Record<string, RegisterDay>;
  totals: RegisterDay;
  closing: number;
}

interface RegisterData {
  month: string;
  daysInMonth: number;
  lastEditableDay: number;
  items: RegisterItem[];
}

const KINDS: Array<{ kind: Kind; label: string; className: string }> = [
  { kind: "used", label: "USED", className: "text-[#0d1f14]" },
  { kind: "waste", label: "WASTE", className: "text-red-700" },
  { kind: "purchased", label: "PURCHASED", className: "text-emerald-700" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const EMPTY: RegisterData = { month: "", daysInMonth: 0, lastEditableDay: 0, items: [] };

export function RegisterView({
  canEdit,
  canExport,
  categories,
}: {
  canEdit: boolean;
  canExport: boolean;
  categories: StockOptionRow[];
}) {
  const [month, setMonth] = React.useState(thisMonth);
  const [category, setCategory] = React.useState("all");
  const [saving, setSaving] = React.useState<string | null>(null);

  const url = `/api/stock/register?month=${month}${category !== "all" ? `&category=${category}` : ""}`;
  const { data, loading, error, reload } = useApi<RegisterData>(
    url,
    (json) => (json as { register?: RegisterData }).register ?? EMPTY,
    EMPTY
  );

  const [y, m] = month.split("-").map(Number);
  const monthLabel = MONTHS[m - 1];
  const items = data.month === month ? data.items : [];
  const days = data.month === month ? data.daysInMonth : 0;
  const showAdjusted = items.some((i) => i.totals.adjusted !== 0);

  async function commit(item: RegisterItem, day: number, kind: Kind, raw: string, previous: number) {
    const trimmed = raw.trim();
    const value = trimmed === "" ? 0 : Number(trimmed);
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Enter a number of 0 or more.");
      return false;
    }
    if (value === previous) return true;
    const key = `${item._id}-${day}-${kind}`;
    setSaving(key);
    const date = `${month}-${String(day).padStart(2, "0")}`;
    let ok: boolean;
    let res: { error?: string };
    try {
      const response = await sendJson("/api/stock/register", "POST", {
        itemId: item._id,
        date,
        kind,
        value,
      });
      ok = response.ok;
      res = response.data;
    } catch {
      setSaving(null);
      toast.error("Network error while saving stock check");
      reload();
      return false;
    }
    setSaving(null);
    if (!ok) {
      toast.error(res.error || "Could not save");
      reload();
      return false;
    }
    reload();
    return true;
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const el = e.currentTarget;
      const col = el.dataset.col;
      const row = Number(el.dataset.row);
      const next = document.querySelector<HTMLInputElement>(
        `input[data-col="${col}"][data-row="${e.key === "ArrowUp" ? row - 1 : row + 1}"]`
      );
      if (next) next.focus();
      else el.blur();
    } else if (e.key === "Escape") {
      e.currentTarget.value = e.currentTarget.defaultValue;
      e.currentTarget.blur();
    }
  }

  const stickyDate = "sticky left-0 z-[2] w-[92px] min-w-[92px] bg-inherit";
  const stickyStatus = "sticky left-[92px] z-[2] w-[110px] min-w-[110px] bg-inherit border-r border-[#e5e2dc]";
  const cell = "border-b border-l border-[#efece6] px-1 py-0.5 text-right tabular-nums";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" onClick={() => setMonth((v) => shiftMonth(v, -1))} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="month"
            className="w-44"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            aria-label="Register month"
          />
          <Button size="icon" variant="outline" onClick={() => setMonth((v) => shiftMonth(v, 1))} aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Select className="w-44" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        {canExport && (
          <a
            href={`/api/stock/export?type=register&month=${month}${category !== "all" ? `&category=${category}` : ""}`}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
          >
            <Download className="h-4 w-4" />
            Export {monthLabel} Register
          </a>
        )}
      </div>

      {canEdit && (
        <p className="flex items-start gap-2 text-xs text-[#5c665e]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Type the day&apos;s total in a cell and press Enter (or click away) to save. Stock updates immediately and
          every change is kept in the stock ledger. Purchases entered here use the item&apos;s average cost; use
          &ldquo;Update Stock&rdquo; on the Inventory tab to record a supplier bill with its rate.
        </p>
      )}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      ) : loading && items.length === 0 ? (
        <div className="rounded-xl border border-[#e5e2dc] bg-white">
          <Loader label="Loading stock register..." />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-[#e5e2dc] bg-white py-10 text-center text-sm text-[#5c665e]">
          No stock items yet. Add your materials on the Inventory tab first.
        </div>
      ) : (
        <div
          className="max-h-[70vh] overflow-auto rounded-xl border border-[#e5e2dc] bg-white"
          role="region"
          aria-label={`Stock register for ${monthLabel} ${y}`}
          tabIndex={0}
        >
          <table className="border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-[3] bg-[#f6f4ef] text-[11px] font-semibold uppercase tracking-wide text-[#465249]">
              <tr className="bg-[#f6f4ef]">
                <th className={cn(stickyDate, "border-b border-[#e5e2dc] px-2 py-2 text-left")}>Date</th>
                <th className={cn(stickyStatus, "border-b px-2 py-2 text-left")}>Status</th>
                {items.map((i) => (
                  <th
                    key={i._id}
                    className="min-w-[84px] max-w-[110px] border-b border-l border-[#e5e2dc] px-1.5 py-2 text-center align-bottom leading-tight"
                    title={`${i.sku} · ${i.name}`}
                  >
                    <div className="line-clamp-2 normal-case text-[#0d1f14]">{i.name}</div>
                    <div className="mt-0.5 font-normal normal-case text-[#7a837c]">{i.unit}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#eef3ef] font-semibold">
                <td className={cn(stickyDate, "border-b border-[#e5e2dc] px-2 py-1.5")}>
                  {monthLabel.toUpperCase()} OPENING
                </td>
                <td className={cn(stickyStatus, "border-b px-2 py-1.5")}>STOCK</td>
                {items.map((i) => (
                  <td key={i._id} className={cn(cell, "px-2 py-1.5")}>
                    {formatQty(i.opening)}
                  </td>
                ))}
              </tr>

              {Array.from({ length: days }, (_, idx) => idx + 1).map((day) => {
                const isSunday = new Date(Date.UTC(y, m - 1, day)).getUTCDay() === 0;
                const locked = !canEdit || day > data.lastEditableDay;
                const dayAdjusted = items.some((i) => (i.days[day]?.adjusted ?? 0) !== 0);
                const rows = [...KINDS];
                return (
                  <React.Fragment key={day}>
                    {rows.map(({ kind, label, className }, k) => (
                      <tr
                        key={kind}
                        className={cn(isSunday ? "bg-[#faf9f6]" : "bg-white", k === 2 && !dayAdjusted && "[&>td]:border-b-[#d6d2c8]")}
                      >
                        <td className={cn(stickyDate, "border-b border-[#efece6] px-2 py-0.5 font-semibold text-[#0d1f14]")}>
                          {k === 0 ? `${monthLabel} - ${String(day).padStart(2, "0")}` : ""}
                          {k === 0 && isSunday && <span className="ml-1 font-normal text-[#7a837c]">Sun</span>}
                        </td>
                        <td className={cn(stickyStatus, "border-b border-b-[#efece6] px-2 py-0.5 font-medium", className)}>
                          {label}
                        </td>
                        {items.map((i, c) => {
                          const value = i.days[day]?.[kind] ?? 0;
                          const key = `${i._id}-${day}-${kind}`;
                          const rowIndex = (day - 1) * 3 + k;
                          return (
                            <td key={i._id} className={cn(cell, saving === key && "bg-amber-50")}>
                              {locked || !i.isActive ? (
                                <span className={cn("block px-1.5 py-1", className)}>{value ? formatQty(value) : ""}</span>
                              ) : (
                                <input
                                  key={`${key}-${value}`}
                                  inputMode="decimal"
                                  defaultValue={value ? String(value) : ""}
                                  data-col={c}
                                  data-row={rowIndex}
                                  aria-label={`${i.name} ${label.toLowerCase()} on ${monthLabel} ${day}`}
                                  className={cn(
                                    "h-7 w-full min-w-[72px] rounded border border-transparent bg-transparent px-1.5 text-right tabular-nums outline-none hover:border-[#e5e2dc] focus:border-[#b85a14] focus:bg-white",
                                    className
                                  )}
                                  onKeyDown={onKeyDown}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onBlur={(e) => {
                                    const el = e.currentTarget;
                                    if (el.value.trim() === el.defaultValue.trim()) return;
                                    commit(i, day, kind, el.value, value).then((ok) => {
                                      if (!ok) el.value = el.defaultValue;
                                    });
                                  }}
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {dayAdjusted && (
                      <tr className={cn(isSunday ? "bg-[#faf9f6]" : "bg-white", "[&>td]:border-b-[#d6d2c8]")}>
                        <td className={cn(stickyDate, "border-b px-2 py-0.5")} />
                        <td
                          className={cn(stickyStatus, "border-b px-2 py-0.5 font-medium text-sky-700")}
                          title="Count corrections, opening stock and other adjustments from the ledger"
                        >
                          ADJUSTED ±
                        </td>
                        {items.map((i) => {
                          const v = i.days[day]?.adjusted ?? 0;
                          return (
                            <td key={i._id} className={cn(cell, "px-2 py-1 text-sky-700")}>
                              {v ? `${v > 0 ? "+" : ""}${formatQty(v)}` : ""}
                            </td>
                          );
                        })}
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 z-[3] bg-[#f6f4ef] font-semibold">
              {[
                { label: "TOTAL USED", pick: (i: RegisterItem) => i.totals.used, cls: "" },
                { label: "TOTAL WASTED", pick: (i: RegisterItem) => i.totals.waste, cls: "text-red-700" },
                { label: "TOTAL PURCHASED", pick: (i: RegisterItem) => i.totals.purchased, cls: "text-emerald-700" },
                ...(showAdjusted
                  ? [{ label: "TOTAL ADJUSTED", pick: (i: RegisterItem) => i.totals.adjusted, cls: "text-sky-700" }]
                  : []),
              ].map((row, idx) => (
                <tr key={row.label} className="bg-[#f6f4ef]">
                  <td className={cn(stickyDate, "border-t border-[#e5e2dc] px-2 py-1")}>
                    {idx === 0 ? `${monthLabel.toUpperCase()} CLOSING` : ""}
                  </td>
                  <td className={cn(stickyStatus, "border-t px-2 py-1", row.cls)}>{row.label}</td>
                  {items.map((i) => (
                    <td key={i._id} className={cn("border-l border-t border-[#e5e2dc] px-2 py-1 text-right tabular-nums", row.cls)}>
                      {formatQty(row.pick(i))}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-[#e3ece5]">
                <td className={cn(stickyDate, "border-t border-[#d6d2c8] px-2 py-1.5")} />
                <td className={cn(stickyStatus, "border-t border-[#d6d2c8] px-2 py-1.5")}>CLOSING STOCK</td>
                {items.map((i) => {
                  const low = i.closing <= i.reorderLevel;
                  return (
                    <td
                      key={i._id}
                      className={cn(
                        "border-l border-t border-[#d6d2c8] px-2 py-1.5 text-right tabular-nums",
                        low ? "text-red-700" : "text-[#0d1f14]"
                      )}
                      title={low ? `At or below reorder level (${formatQty(i.reorderLevel)} ${i.unit})` : undefined}
                    >
                      {formatQty(i.closing)}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
