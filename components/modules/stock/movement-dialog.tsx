"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import {
  ADJUSTMENT_REASON_OPTIONS,
  MOVEMENT_LABELS,
  formatQty,
  sendJson,
  todayLocal,
  type MovementType,
  type OrderOption,
  type StockItemRow,
  type SupplierRow,
} from "./types";

interface FormState {
  type: MovementType;
  itemId: string;
  quantity: string;
  date: string;
  unitCost: string;
  supplierId: string;
  billNumber: string;
  orderId: string;
  direction: "add" | "remove";
  reason: string;
  notes: string;
}

function emptyForm(type: MovementType, itemId: string): FormState {
  return {
    type,
    itemId,
    quantity: "",
    date: todayLocal(),
    unitCost: "",
    supplierId: "",
    billNumber: "",
    orderId: "",
    direction: "remove",
    reason: "wastage",
    notes: "",
  };
}

const CLOSED_ORDER_STATUSES = ["delivered", "cancelled"];

export function MovementDialog({
  open,
  onClose,
  initialType,
  initialItemId,
  items,
  suppliers,
  orders,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initialType: MovementType;
  initialItemId: string;
  items: StockItemRow[];
  suppliers: SupplierRow[];
  orders: OrderOption[];
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<FormState>(() => emptyForm(initialType, initialItemId));
  const [saving, setSaving] = React.useState(false);
  const [lastKey, setLastKey] = React.useState<string | null>(null);

  // Reset the form each time the dialog opens.
  const key = open ? `${initialType}:${initialItemId}` : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      const f = emptyForm(initialType, initialItemId);
      const item = items.find((i) => i._id === initialItemId);
      if (initialType === "purchase" && item) {
        f.unitCost = item.avgCost ? String(item.avgCost) : "";
        f.supplierId = item.preferredSupplier?._id || "";
      }
      setForm(f);
    }
  }

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const item = items.find((i) => i._id === form.itemId);
  const qtyNum = Number(form.quantity) || 0;

  const availableOrders =
    form.type === "issue" ? orders.filter((o) => !CLOSED_ORDER_STATUSES.includes(o.status)) : orders;

  function onItemChange(itemId: string) {
    const next = items.find((i) => i._id === itemId);
    set({
      itemId,
      ...(form.type === "purchase" && next
        ? {
            unitCost: next.avgCost ? String(next.avgCost) : form.unitCost,
            supplierId: next.preferredSupplier?._id || form.supplierId,
          }
        : {}),
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.itemId) {
      toast.error("Select a stock item");
      return;
    }
    const base = { type: form.type, itemId: form.itemId, date: form.date, notes: form.notes };
    let payload: Record<string, unknown>;
    switch (form.type) {
      case "purchase":
        payload = {
          ...base,
          quantity: form.quantity,
          unitCost: form.unitCost || 0,
          supplierId: form.supplierId || null,
          billNumber: form.billNumber,
        };
        break;
      case "issue":
      case "return":
        payload = { ...base, quantity: form.quantity, orderId: form.orderId };
        break;
      default:
        payload = {
          ...base,
          quantity: form.direction === "remove" ? -Math.abs(qtyNum) : Math.abs(qtyNum),
          reason: form.reason,
        };
    }

    setSaving(true);
    try {
      const { ok, data } = await sendJson("/api/stock/movements", "POST", payload);
      if (!ok) {
        toast.error(data.error || "Failed to save stock entry");
        return;
      }
      toast.success(`${MOVEMENT_LABELS[form.type]} recorded`);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={MOVEMENT_LABELS[form.type]}
      description="Every entry is saved in the stock ledger. Mistakes are corrected with an adjustment."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mv-type">Entry Type</Label>
            <Select id="mv-type" value={form.type} onChange={(e) => set({ type: e.target.value as MovementType })}>
              {(Object.keys(MOVEMENT_LABELS) as MovementType[]).map((t) => (
                <option key={t} value={t}>
                  {MOVEMENT_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mv-date">Date</Label>
            <Input
              id="mv-date"
              type="date"
              max={todayLocal()}
              required
              value={form.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="mv-item">Stock Item</Label>
            <Select id="mv-item" required value={form.itemId} onChange={(e) => onItemChange(e.target.value)}>
              <option value="">— Select item —</option>
              {items
                .filter((i) => i.isActive)
                .map((i) => (
                  <option key={i._id} value={i._id}>
                    {i.sku} · {i.name} ({formatQty(i.currentQty)} {i.unit} in stock)
                  </option>
                ))}
            </Select>
            {item && (
              <p className="text-xs text-slate-500">
                In stock:{" "}
                <strong>
                  {formatQty(item.currentQty)} {item.unit}
                </strong>{" "}
                · Avg cost {formatCurrency(item.avgCost)} / {item.unit}
                {item.isLow && <span className="ml-2 font-medium text-amber-700">Low stock</span>}
              </p>
            )}
          </div>

          {form.type === "adjustment" && (
            <div className="space-y-1.5">
              <Label htmlFor="mv-dir">Adjustment</Label>
              <Select
                id="mv-dir"
                value={form.direction}
                onChange={(e) => set({ direction: e.target.value as "add" | "remove" })}
              >
                <option value="remove">Remove from stock</option>
                <option value="add">Add to stock</option>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="mv-qty">Quantity{item ? ` (${item.unit})` : ""}</Label>
            <Input
              id="mv-qty"
              type="number"
              min="0"
              step="any"
              required
              value={form.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
            />
          </div>

          {form.type === "purchase" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="mv-cost">Cost per Unit (INR)</Label>
                <Input
                  id="mv-cost"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={form.unitCost}
                  onChange={(e) => set({ unitCost: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mv-sup">Supplier</Label>
                <Select id="mv-sup" value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
                  <option value="">— Not specified —</option>
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mv-bill">Bill / Invoice No.</Label>
                <Input id="mv-bill" value={form.billNumber} onChange={(e) => set({ billNumber: e.target.value })} />
              </div>
              {qtyNum > 0 && (
                <p className="text-sm text-slate-600 sm:col-span-2">
                  Purchase value: <strong>{formatCurrency(qtyNum * (Number(form.unitCost) || 0))}</strong>
                </p>
              )}
            </>
          )}

          {(form.type === "issue" || form.type === "return") && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="mv-order">Order</Label>
              <Select id="mv-order" required value={form.orderId} onChange={(e) => set({ orderId: e.target.value })}>
                <option value="">— Select order —</option>
                {availableOrders.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.orderNumber} · {o.title} ({o.status})
                  </option>
                ))}
              </Select>
              {form.type === "issue" && item && qtyNum > 0 && (
                <p className="text-xs text-slate-500">
                  Material cost charged to the order: about {formatCurrency(qtyNum * item.avgCost)}
                  {qtyNum > item.currentQty && (
                    <span className="ml-2 font-medium text-red-600">
                      More than available stock ({formatQty(item.currentQty)} {item.unit})
                    </span>
                  )}
                </p>
              )}
            </div>
          )}

          {form.type === "adjustment" && (
            <div className="space-y-1.5">
              <Label htmlFor="mv-reason">Reason</Label>
              <Select id="mv-reason" value={form.reason} onChange={(e) => set({ reason: e.target.value })}>
                {ADJUSTMENT_REASON_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mv-notes">Notes{form.type === "adjustment" ? " (required)" : ""}</Label>
          <Textarea
            id="mv-notes"
            required={form.type === "adjustment"}
            minLength={form.type === "adjustment" ? 3 : undefined}
            value={form.notes}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Entry"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
