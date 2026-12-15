"use client";

import * as React from "react";
import {
  Plus,
  Search,
  AlertTriangle,
  Package,
  PackageX,
  CheckCircle2,
  ArrowDownUp,
  Download,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import {
  formatQty,
  useApi,
  useStockOptions,
  type StockItemRow,
  type SupplierRow,
  type OrderOption,
  type MovementType,
} from "@/components/modules/stock/types";
import { ItemDialog } from "@/components/modules/stock/item-dialog";
import { MovementDialog } from "@/components/modules/stock/movement-dialog";
import { SupplierDialog } from "@/components/modules/stock/supplier-dialog";
import { RegisterView } from "@/components/modules/stock/register-view";
import { ListsDialog } from "@/components/modules/stock/lists-dialog";
import { RowDeleteButton } from "@/components/ui/row-delete-button";
import { Loader } from "@/components/ui/loader";

interface SummaryData {
  totalItems: number;
  totalValue: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export function StockClient({ currentUserRole }: { currentUserRole: UserRole }) {
  const [view, setView] = React.useState<"inventory" | "register">("inventory");
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [lowStockOnly, setLowStockOnly] = React.useState(false);

  const [itemDialogOpen, setItemDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<StockItemRow | null>(null);

  const [movementDialogOpen, setMovementDialogOpen] = React.useState(false);
  const [movementItem, setMovementItem] = React.useState<StockItemRow | null>(null);
  const [movementType, setMovementType] = React.useState<MovementType>("purchase");

  const [supplierDialogOpen, setSupplierDialogOpen] = React.useState(false);
  const [listsDialogOpen, setListsDialogOpen] = React.useState(false);
  const [editingSupplier, setEditingSupplier] = React.useState<SupplierRow | null>(null);

  const { options, reload: reloadOptions, labelFor } = useStockOptions();

  const isAdmin = currentUserRole === "admin";
  const canManage = currentUserRole === "admin" || currentUserRole === "manager";

  const itemsQuery = React.useMemo(() => {
    const p = new URLSearchParams();
    if (search) p.set("search", search);
    if (category !== "all") p.set("category", category);
    if (lowStockOnly) p.set("lowStock", "true");
    return `/api/stock/items?${p.toString()}`;
  }, [search, category, lowStockOnly]);

  const {
    data: items,
    loading,
    reload: reloadItems,
  } = useApi<StockItemRow[]>(
    itemsQuery,
    (json) => ((json as { items?: StockItemRow[] }).items ?? []),
    []
  );

  const {
    data: summary,
    reload: reloadSummary,
  } = useApi<SummaryData>(
    "/api/stock/summary",
    (json) =>
      (json as { summary?: SummaryData }).summary ?? {
        totalItems: 0,
        totalValue: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
      },
    { totalItems: 0, totalValue: 0, lowStockCount: 0, outOfStockCount: 0 }
  );

  const { data: suppliers, reload: reloadSuppliers } = useApi<SupplierRow[]>(
    "/api/stock/suppliers",
    (json) => ((json as { suppliers?: SupplierRow[] }).suppliers ?? []),
    []
  );

  const { data: orders } = useApi<OrderOption[]>(
    "/api/orders",
    (json) => ((json as { orders?: OrderOption[] }).orders ?? []),
    []
  );

  const refreshAll = React.useCallback(() => {
    reloadItems();
    reloadSummary();
    reloadSuppliers();
  }, [reloadItems, reloadSummary, reloadSuppliers]);

  const healthyCount = Math.max(0, summary.totalItems - summary.lowStockCount);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">
            Stock &amp; Inventory Management
          </h1>
          <p className="text-sm text-[#5c665e]">
            Track raw materials, reorder thresholds, and live low-stock alert counts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <a
              href="/api/stock/export"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d6d2c8] bg-white px-4 text-sm font-medium text-[#0d1f14] hover:bg-[#f5f3ee]"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </a>
          )}
          {isAdmin && (
            <Button variant="outline" onClick={() => setListsDialogOpen(true)}>
              Manage Lists
            </Button>
          )}
          {canManage && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setEditingSupplier(null);
                  setSupplierDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Supplier
              </Button>
              <Button
                onClick={() => {
                  setEditingItem(null);
                  setItemDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Stock Item
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Stock Count KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Stock Items"
          value={summary.totalItems}
          subtitle={isAdmin ? `Value: ${formatCurrency(summary.totalValue)}` : "Active SKUs"}
          icon={<Package className="h-5 w-5" />}
          accentClass="bg-[#eef3ef] text-[#0d1f14]"
        />
        <StatCard
          title="Low Stock Alerts"
          value={summary.lowStockCount}
          subtitle="At or below reorder level"
          icon={<AlertTriangle className="h-5 w-5" />}
          accentClass="bg-amber-50 text-amber-700"
        />
        <StatCard
          title="Out of Stock"
          value={summary.outOfStockCount}
          subtitle="Zero quantity remaining"
          icon={<PackageX className="h-5 w-5" />}
          accentClass="bg-red-50 text-red-700"
        />
        <StatCard
          title="Healthy Stock"
          value={healthyCount}
          subtitle="Above reorder level"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentClass="bg-emerald-50 text-emerald-700"
        />
      </div>

      {/* Low Stock Alert Banner */}
      {summary.lowStockCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#b85a14]" />
            <span>
              <strong>{summary.lowStockCount}</strong>{" "}
              {summary.lowStockCount === 1 ? "material is" : "materials are"} at or below reorder level
              {summary.outOfStockCount > 0 ? ` (${summary.outOfStockCount} out of stock)` : ""}.
            </span>
          </div>
          <Button
            size="sm"
            variant={lowStockOnly ? "secondary" : "outline"}
            onClick={() => setLowStockOnly((v) => !v)}
          >
            {lowStockOnly
              ? "Show All Stock"
              : `Filter Low Stock (${summary.lowStockCount})`}
          </Button>
        </div>
      )}

      {/* View switch */}
      <div role="tablist" aria-label="Stock views" className="inline-flex rounded-lg border border-[#d6d2c8] bg-white p-1">
        {([
          ["inventory", "Inventory"],
          ["register", "Monthly Register"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={view === key}
            onClick={() => {
              setView(key);
              if (key === "inventory") refreshAll();
            }}
            className={
              view === key
                ? "rounded-md bg-[#0d1f14] px-4 py-1.5 text-sm font-medium text-white"
                : "rounded-md px-4 py-1.5 text-sm font-medium text-[#465249] hover:bg-[#f5f3ee]"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {view === "register" ? (
        <RegisterView canEdit={canManage} canExport={canManage} categories={options.categories} />
      ) : (
        <>
      {/* Search & Filters */}
        <search className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search by item name, SKU, or location..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="w-44"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {options.categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button
            variant={lowStockOnly ? "default" : "outline"}
            onClick={() => setLowStockOnly((v) => !v)}
          >
            <AlertTriangle className="h-4 w-4" />
            Low Stock ({summary.lowStockCount})
          </Button>
        </search>
  
        <DataTableWrapper label="Stock inventory table">
          <TableHead>
            <tr>
              <Th>SKU</Th>
              <Th>Item</Th>
              <Th>Category</Th>
              <Th>Current Qty</Th>
              <Th>Reorder At</Th>
              <Th>Status</Th>
              {isAdmin && <Th>Avg Cost</Th>}
              {canManage && <Th className="text-right">Actions</Th>}
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableRow>
                <Td colSpan={8} className="py-2 text-center">
                  <Loader label="Loading stock items..." />
                </Td>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <Td colSpan={8} className="py-8 text-center text-[#5c665e]">
                  No stock items found.
                </Td>
              </TableRow>
            ) : (
              items.map((item) => {
                const isOut = item.currentQty <= 0;
                const isLow = !isOut && item.isLow;
                return (
                  <TableRow
                    key={item._id}
                    className={
                      isOut ? "bg-red-50/40" : isLow ? "bg-amber-50/40" : undefined
                    }
                  >
                    <Td className="font-mono text-xs font-medium">{item.sku}</Td>
                    <Td>
                      <div className="font-medium text-[#0d1f14]">{item.name}</div>
                      <div className="text-xs text-[#5c665e]">
                        {item.location || "Main Store"}
                        {item.preferredSupplier?.name
                          ? ` · ${item.preferredSupplier.name}`
                          : ""}
                      </div>
                    </Td>
                    <Td>{labelFor("category", item.category)}</Td>
                    <Td className="font-semibold tabular-nums">
                      {formatQty(item.currentQty)} {item.unit}
                    </Td>
                    <Td className="text-[#5c665e] tabular-nums">
                      {formatQty(item.reorderLevel)} {item.unit}
                    </Td>
                    <Td>
                      {isOut ? (
                        <Badge variant="destructive">Out of Stock</Badge>
                      ) : isLow ? (
                        <Badge variant="warning">Low Stock</Badge>
                      ) : (
                        <Badge variant="success">In Stock</Badge>
                      )}
                    </Td>
                    {isAdmin && <Td>{formatCurrency(item.avgCost)}</Td>}
                    {canManage && (
                      <Td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setMovementItem(item);
                              setMovementType("purchase");
                              setMovementDialogOpen(true);
                            }}
                          >
                            <ArrowDownUp className="h-3.5 w-3.5" />
                            Update Stock
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditingItem(item);
                              setItemDialogOpen(true);
                            }}
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {isAdmin && (
                            <RowDeleteButton
                              url={`/api/stock/items/${item._id}`}
                              label={`stock item ${item.name}`}
                              extraWarning="Items with stock history can't be deleted; mark them inactive instead."
                              onDeleted={refreshAll}
                            />
                          )}
                        </div>
                      </Td>
                    )}
                  </TableRow>
                );
              })
            )}
          </tbody>
        </DataTableWrapper>
        </>
      )}

      <ItemDialog
        open={itemDialogOpen}
        onClose={() => setItemDialogOpen(false)}
        editing={editingItem}
        suppliers={suppliers}
        options={options}
        onOptionsChanged={reloadOptions}
        onSaved={refreshAll}
      />

      <MovementDialog
        open={movementDialogOpen}
        onClose={() => setMovementDialogOpen(false)}
        items={items}
        suppliers={suppliers}
        orders={orders}
        initialItemId={movementItem?._id ?? ""}
        initialType={movementType}
        onSaved={refreshAll}
      />

      <ListsDialog
        open={listsDialogOpen}
        onClose={() => setListsDialogOpen(false)}
        options={options}
        onChanged={reloadOptions}
      />

      <SupplierDialog
        open={supplierDialogOpen}
        onClose={() => setSupplierDialogOpen(false)}
        editing={editingSupplier}
        onSaved={refreshAll}
      />
    </div>
  );
}
