"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Clock,
  CalendarOff,
  Printer,
  ShoppingBag,
  Receipt,
  IndianRupee,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Wallet,
  X,
  ExternalLink,
  Search,
} from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { cn, formatCurrency } from "@/lib/utils";
import type {
  AdminCardDetailsResponse,
  AdminCardKey,
  DetailTone,
} from "@/lib/types/dashboard-details";

interface AdminKpiMetrics {
  totalEmployees: number;
  activeEmployees: number;
  presentToday: number;
  pendingLeaves: number;
  totalClients: number;
  activeOrders: number;
  todaySales: { total: number; count: number };
  salesSummary: {
    totalSales: number;
    salesCount: number;
    gst: number;
    purchases: number;
    operatingExpenses: number;
    expenses: number;
    grossRevenue: number;
    netRevenue: number;
  };
  totalSalesDue: { total: number; count: number };
  pendingExpenses: number;
  totalRevenue: number;
  overdueInvoices: number;
  lowStockCount: number;
}

const SUMMARY_TONE: Record<string, string> = {
  default: "border-[#e5e2dc] bg-[#faf9f6] text-[#0d1f14]",
  emerald: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  rose: "border-rose-200 bg-rose-50/70 text-rose-900",
  amber: "border-amber-200 bg-amber-50/70 text-amber-900",
};

const CELL_TONE: Record<DetailTone, string> = {
  default: "text-[#0d1f14]",
  bold: "font-medium text-[#0d1f14]",
  muted: "text-[#5c665e]",
  emerald: "font-medium text-emerald-700",
  rose: "font-medium text-rose-700",
  amber: "font-medium text-amber-700",
};

export function AdminKpiGrid({
  monthLabel,
  metrics,
}: {
  monthLabel: string;
  metrics: AdminKpiMetrics;
}) {
  const [activeCard, setActiveCard] = React.useState<AdminCardKey | null>(null);
  const [details, setDetails] = React.useState<AdminCardDetailsResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTableIdx, setActiveTableIdx] = React.useState(0);
  const [search, setSearch] = React.useState("");

  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  const openCard = React.useCallback((card: AdminCardKey) => {
    setActiveCard(card);
    setActiveTableIdx(0);
    setSearch("");
    setError(null);
    setDetails(null);
  }, []);

  const closeModal = React.useCallback(() => {
    dialogRef.current?.close();
  }, []);

  // Open native modal dialog when a card is selected
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeCard) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeCard]);

  // Sync React state when browser closes dialog via Esc, backdrop, or close button
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onClose = () => {
      dialog.returnValue = "";
      setActiveCard(null);
    };
    dialog.addEventListener("close", onClose);

    // Fallback light-dismiss for browsers without <dialog closedby="any"> (e.g. Safari)
    let cleanupOutside: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupOutside = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", onClose);
      cleanupOutside?.();
    };
  }, []);

  // Fetch card details on demand
  React.useEffect(() => {
    if (!activeCard) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(`/api/dashboard/card-details?card=${encodeURIComponent(activeCard)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Failed to load details");
        }
        return res.json() as Promise<AdminCardDetailsResponse>;
      })
      .then((data) => {
        setDetails(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err.message || "Failed to load details");
        setLoading(false);
      });

    return () => controller.abort();
  }, [activeCard]);

  const activeTable = details?.tables[activeTableIdx] ?? details?.tables[0];
  const filteredRows = React.useMemo(() => {
    if (!activeTable) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeTable.rows;
    return activeTable.rows.filter((row) =>
      row.cells.some((c) => c.text.toLowerCase().includes(q))
    );
  }, [activeTable, search]);

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#5c665e]">
            {monthLabel} · Sales &amp; Revenue
          </h2>
          <span className="text-xs text-[#5c665e]">Click any card for full details</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Sales (This Month)"
            value={formatCurrency(metrics.salesSummary.totalSales)}
            subtitle={`${metrics.salesSummary.salesCount} sales · incl. GST ${formatCurrency(metrics.salesSummary.gst)}`}
            icon={<ShoppingBag className="h-5 w-5" />}
            accentClass="bg-[#eef3ef] text-[#0d1f14]"
            onClick={() => openCard("sales-month")}
          />
          <StatCard
            title="Expenses for Sales"
            value={formatCurrency(metrics.salesSummary.expenses)}
            subtitle={`Purchases ${formatCurrency(metrics.salesSummary.purchases)} · Expenses ${formatCurrency(metrics.salesSummary.operatingExpenses)}`}
            icon={<TrendingDown className="h-5 w-5" />}
            accentClass="bg-rose-50 text-rose-700"
            onClick={() => openCard("expenses-month")}
          />
          <StatCard
            title="Gross Revenue"
            value={formatCurrency(metrics.salesSummary.grossRevenue)}
            subtitle="Total sales − purchases"
            icon={<TrendingUp className="h-5 w-5" />}
            accentClass="bg-emerald-50 text-emerald-700"
            onClick={() => openCard("gross-revenue")}
          />
          <StatCard
            title="Net Revenue"
            value={formatCurrency(metrics.salesSummary.netRevenue)}
            subtitle="Gross revenue − daily expenses & claims"
            icon={<Wallet className="h-5 w-5" />}
            accentClass={
              metrics.salesSummary.netRevenue >= 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }
            onClick={() => openCard("net-revenue")}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={metrics.totalEmployees}
          subtitle={`${metrics.activeEmployees} active`}
          icon={<Users className="h-5 w-5" />}
          onClick={() => openCard("employees")}
        />
        <StatCard
          title="Present Today"
          value={metrics.presentToday}
          subtitle={`${metrics.pendingLeaves} pending leave requests`}
          icon={<Clock className="h-5 w-5" />}
          accentClass="bg-emerald-50 text-emerald-600"
          onClick={() => openCard("present-today")}
        />
        <StatCard
          title="Active Orders"
          value={metrics.activeOrders}
          subtitle={`${metrics.totalClients} active clients`}
          icon={<Printer className="h-5 w-5" />}
          accentClass="bg-[#eef3ef] text-[#0d1f14]"
          onClick={() => openCard("active-orders")}
        />
        <StatCard
          title="Total Collected Revenue"
          value={formatCurrency(metrics.totalRevenue)}
          subtitle={`${metrics.overdueInvoices} overdue invoices · ${metrics.totalSalesDue.count} unpaid sales`}
          icon={<IndianRupee className="h-5 w-5" />}
          accentClass="bg-[#fdf3eb] text-[#b85a14]"
          onClick={() => openCard("collected-revenue")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today's Sales"
          value={formatCurrency(metrics.todaySales.total)}
          subtitle={`${metrics.todaySales.count} entr${metrics.todaySales.count === 1 ? "y" : "ies"} in Daily Sales`}
          icon={<ShoppingBag className="h-5 w-5" />}
          onClick={() => openCard("today-sales")}
        />
        <StatCard
          title="Pending Leave Approvals"
          value={metrics.pendingLeaves}
          icon={<CalendarOff className="h-5 w-5" />}
          accentClass="bg-amber-50 text-amber-600"
          onClick={() => openCard("pending-leaves")}
        />
        <StatCard
          title="Pending Expense Claims"
          value={metrics.pendingExpenses}
          icon={<Receipt className="h-5 w-5" />}
          accentClass="bg-rose-50 text-rose-600"
          onClick={() => openCard("pending-expenses")}
        />
        <StatCard
          title="Low Stock Alerts"
          value={metrics.lowStockCount}
          subtitle="Items at or below threshold"
          icon={<AlertTriangle className="h-5 w-5" />}
          accentClass="bg-amber-50 text-amber-700"
          onClick={() => openCard("low-stock")}
        />
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-[min(94vw,68rem)] max-h-[88vh] rounded-2xl border border-[#e5e2dc] bg-white p-0 text-[#0d1f14] shadow-2xl open:flex open:flex-col"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e2dc] bg-[#faf9f6] px-6 py-4">
          <div>
            <h1 id={titleId} className="text-lg font-semibold text-[#0d1f14]">
              {details?.title || "Loading details…"}
            </h1>
            {details?.description && (
              <p className="mt-1 text-sm text-[#5c665e]">{details.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close dialog"
            autoFocus
            className="cursor-pointer rounded-lg p-1.5 text-[#5c665e] hover:bg-[#e5e2dc]/60 hover:text-[#0d1f14]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center py-12 text-sm text-[#5c665e]">
              Loading full details…
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {details && !loading && (
            <>
              {details.formula && (
                <div className="rounded-xl border border-[#e5e2dc] bg-[#faf9f6] px-4 py-2.5 text-xs font-medium text-[#0d1f14]">
                  {details.formula}
                </div>
              )}

              {details.summary.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {details.summary.map((item) => (
                    <div
                      key={item.label}
                      className={cn(
                        "rounded-xl border px-4 py-3",
                        SUMMARY_TONE[item.tone || "default"]
                      )}
                    >
                      <p className="text-[11px] font-medium uppercase tracking-wider opacity-75">
                        {item.label}
                      </p>
                      <p className="mt-1 text-lg font-bold tabular-nums">{item.value}</p>
                      {item.sub && <p className="mt-0.5 text-xs opacity-75">{item.sub}</p>}
                    </div>
                  ))}
                </div>
              )}

              {details.tables.length > 0 && activeTable && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {details.tables.length > 1 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {details.tables.map((tbl, idx) => (
                          <button
                            key={tbl.title}
                            type="button"
                            onClick={() => {
                              setActiveTableIdx(idx);
                              setSearch("");
                            }}
                            className={cn(
                              "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition",
                              idx === activeTableIdx
                                ? "bg-[#0d1f14] text-white"
                                : "bg-[#f3f1ec] text-[#5c665e] hover:bg-[#e5e2dc] hover:text-[#0d1f14]"
                            )}
                          >
                            {tbl.title}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <h2 className="text-sm font-semibold text-[#0d1f14]">
                        {activeTable.title}
                      </h2>
                    )}

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5c665e]" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter rows…"
                        aria-label="Filter table rows"
                        className="w-full rounded-lg border border-[#e5e2dc] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0d1f14] placeholder:text-[#5c665e] focus:border-[#b85a14] focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredRows.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#e5e2dc] py-8 text-center text-sm text-[#5c665e]">
                      {search.trim() ? "No matching records." : activeTable.emptyText}
                    </p>
                  ) : (
                    <DataTableWrapper label={activeTable.title}>
                      <TableHead>
                        <tr>
                          {activeTable.columns.map((col) => (
                            <Th key={col}>{col}</Th>
                          ))}
                        </tr>
                      </TableHead>
                      <tbody>
                        {filteredRows.map((row) => (
                          <TableRow key={row.id}>
                            {row.cells.map((cell, cIdx) => (
                              <Td
                                key={cIdx}
                                className={CELL_TONE[cell.tone || "default"]}
                              >
                                {cell.text}
                              </Td>
                            ))}
                          </TableRow>
                        ))}
                      </tbody>
                    </DataTableWrapper>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {details && details.links.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e2dc] bg-[#faf9f6] px-6 py-3">
            <div className="flex flex-wrap gap-2">
              {details.links.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e2dc] bg-white px-3 py-1.5 text-xs font-medium text-[#0d1f14] transition hover:border-[#b85a14]/50 hover:text-[#b85a14]"
                >
                  {lnk.label}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="cursor-pointer rounded-lg bg-[#0d1f14] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0d1f14]/90"
            >
              Close
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
