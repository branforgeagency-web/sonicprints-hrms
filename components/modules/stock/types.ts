import * as React from "react";

/** Built-in fallbacks only; the live lists come from /api/stock/options (useStockOptions). */
export const CATEGORY_OPTIONS = [
  { value: "paper", label: "Paper" },
  { value: "ink", label: "Ink" },
  { value: "toner", label: "Toner" },
  { value: "vinyl", label: "Vinyl" },
  { value: "flex", label: "Flex" },
  { value: "plates", label: "Plates" },
  { value: "lamination", label: "Lamination" },
  { value: "packaging", label: "Packaging" },
  { value: "other", label: "Other" },
] as const;

export const UNIT_OPTIONS = [
  "sheets",
  "reams",
  "rolls",
  "meters",
  "sq-ft",
  "kg",
  "litres",
  "ml",
  "pcs",
  "boxes",
] as const;

export const ADJUSTMENT_REASON_OPTIONS = [
  { value: "damage", label: "Damaged" },
  { value: "wastage", label: "Wastage / misprint" },
  { value: "count-correction", label: "Physical count correction" },
  { value: "other", label: "Other" },
] as const;

export type MovementType = "purchase" | "issue" | "return" | "adjustment";

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  purchase: "Stock In (Purchase)",
  issue: "Issue to Order",
  return: "Return from Order",
  adjustment: "Adjustment",
};

export interface SupplierRow {
  _id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstNumber: string;
  address: string;
  notes: string;
  isActive: boolean;
}

export interface StockItemRow {
  _id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  currentQty: number;
  reorderLevel: number;
  avgCost: number;
  stockValue: number;
  isLow: boolean;
  location: string;
  notes: string;
  isActive: boolean;
  preferredSupplier?: { _id: string; name: string; phone?: string } | null;
}

/** Every ledger type, including daily "usage" entered from the Monthly Register. */
export type LedgerType = MovementType | "usage";

export const LEDGER_LABELS: Record<LedgerType, string> = {
  ...MOVEMENT_LABELS,
  usage: "Daily Use (Register)",
};

export interface MovementRow {
  _id: string;
  type: LedgerType;
  quantity: number;
  unitCost: number;
  totalCost: number;
  balanceAfter: number;
  date: string;
  billNumber: string;
  reason?: string | null;
  notes: string;
  item?: { _id: string; sku: string; name: string; unit: string } | null;
  order?: { _id: string; orderNumber: string; title: string } | null;
  supplier?: { _id: string; name: string } | null;
  createdBy?: { _id: string; name: string } | null;
}

export interface OrderOption {
  _id: string;
  orderNumber: string;
  title: string;
  status: string;
}

export function formatQty(n: number | undefined | null): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n ?? 0);
}

export function todayLocal(): string {
  const d = new Date();
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Small fetch hook: loads JSON from `url`, exposes data/loading/reload without setState-in-effect issues. */

export function useApi<T>(url: string | null, pick: (json: unknown) => T, initial: T) {
  const [data, setData] = React.useState<T>(initial);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);
  const pickRef = React.useRef(pick);

  React.useEffect(() => {
    pickRef.current = pick;
  });

  React.useEffect(() => {
    if (!url) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(url);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || "Failed to load");
        } else {
          setError(null);
          setData(pickRef.current(json));
        }
      } catch {
        if (!cancelled) setError("Network error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, version]);

  const reload = React.useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, error, reload };
}

export async function sendJson(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data } as { ok: boolean; data: { error?: string; [k: string]: unknown } };
}

export interface StockOptionRow {
  _id: string;
  kind: "category" | "unit";
  value: string;
  label: string;
  isActive: boolean;
  itemCount: number;
}

export interface StockOptionsData {
  categories: StockOptionRow[];
  units: StockOptionRow[];
}

const FALLBACK_OPTIONS: StockOptionsData = {
  categories: CATEGORY_OPTIONS.map((c) => ({
    _id: c.value,
    kind: "category",
    value: c.value,
    label: c.label,
    isActive: true,
    itemCount: 0,
  })),
  units: UNIT_OPTIONS.map((u) => ({ _id: u, kind: "unit", value: u, label: u, isActive: true, itemCount: 0 })),
};

/** User-editable category / unit lists, shared by the item dialog and filters. */
export function useStockOptions() {
  const { data, reload } = useApi<StockOptionsData>(
    "/api/stock/options",
    (json) => {
      const j = json as Partial<StockOptionsData>;
      return { categories: j.categories ?? [], units: j.units ?? [] };
    },
    FALLBACK_OPTIONS
  );
  const labelFor = React.useCallback(
    (kind: "category" | "unit", value: string) => {
      const list = kind === "category" ? data.categories : data.units;
      return list.find((o) => o.value === value)?.label ?? value;
    },
    [data]
  );
  return { options: data, reload, labelFor };
}
