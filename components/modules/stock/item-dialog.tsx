"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { sendJson, type StockItemRow, type StockOptionsData, type SupplierRow } from "./types";
import { OptionSelect } from "./option-select";

const EMPTY = {
  sku: "",
  name: "",
  category: "paper",
  unit: "sheets",
  reorderLevel: "0",
  location: "",
  preferredSupplierId: "",
  notes: "",
  isActive: true,
  openingQty: "0",
  openingUnitCost: "0",
};

export function ItemDialog({
  open,
  onClose,
  editing,
  suppliers,
  options,
  onOptionsChanged,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: StockItemRow | null;
  suppliers: SupplierRow[];
  options: StockOptionsData;
  onOptionsChanged: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState(EMPTY);
  const [saving, setSaving] = React.useState(false);
  const [lastKey, setLastKey] = React.useState<string | null>(null);

  // Reset the form whenever the dialog opens for a different item.
  const key = open ? editing?._id ?? "new" : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      setForm(
        editing
          ? {
              sku: editing.sku,
              name: editing.name,
              category: editing.category,
              unit: editing.unit,
              reorderLevel: String(editing.reorderLevel),
              location: editing.location || "",
              preferredSupplierId: editing.preferredSupplier?._id || "",
              notes: editing.notes || "",
              isActive: editing.isActive,
              openingQty: "0",
              openingUnitCost: "0",
            }
          : EMPTY
      );
    }
  }

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        sku: form.sku,
        name: form.name,
        category: form.category,
        unit: form.unit,
        reorderLevel: form.reorderLevel,
        location: form.location,
        preferredSupplierId: form.preferredSupplierId || null,
        notes: form.notes,
        isActive: form.isActive,
      };
      if (!editing) {
        payload.openingQty = form.openingQty;
        payload.openingUnitCost = form.openingUnitCost;
      }
      const { ok, data } = editing
        ? await sendJson(`/api/stock/items/${editing._id}`, "PATCH", payload)
        : await sendJson("/api/stock/items", "POST", payload);
      if (!ok) {
        toast.error(data.error || "Failed to save item");
        return;
      }
      toast.success(editing ? "Item updated" : "Item added");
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
      title={editing ? `Edit ${editing.name}` : "Add Stock Item"}
      description="Raw materials used in printing jobs. Quantities change only through stock entries."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="si-name">Item Name</Label>
            <Input
              id="si-name"
              required
              placeholder="e.g. Art Paper 300 GSM 12x18"
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-sku">SKU / Code</Label>
            <Input
              id="si-sku"
              placeholder={editing ? "" : "Auto-generated if blank"}
              value={form.sku}
              onChange={(e) => set({ sku: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-cat">Category</Label>
            <OptionSelect
              id="si-cat"
              kind="category"
              value={form.category}
              options={options.categories}
              onChange={(v) => set({ category: v })}
              onAdded={onOptionsChanged}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-unit">Unit</Label>
            <OptionSelect
              id="si-unit"
              kind="unit"
              value={form.unit}
              options={options.units}
              onChange={(v) => set({ unit: v })}
              onAdded={onOptionsChanged}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-reorder">Reorder Level</Label>
            <Input
              id="si-reorder"
              type="number"
              min="0"
              step="any"
              value={form.reorderLevel}
              onChange={(e) => set({ reorderLevel: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-loc">Storage Location</Label>
            <Input
              id="si-loc"
              placeholder="e.g. Rack A2"
              value={form.location}
              onChange={(e) => set({ location: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-sup">Preferred Supplier</Label>
            <Select
              id="si-sup"
              value={form.preferredSupplierId}
              onChange={(e) => set({ preferredSupplierId: e.target.value })}
            >
              <option value="">— None —</option>
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          {!editing && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="si-open">Opening Quantity</Label>
                <Input
                  id="si-open"
                  type="number"
                  min="0"
                  step="any"
                  value={form.openingQty}
                  onChange={(e) => set({ openingQty: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-opencost">Opening Cost per Unit (INR)</Label>
                <Input
                  id="si-opencost"
                  type="number"
                  min="0"
                  step="any"
                  value={form.openingUnitCost}
                  onChange={(e) => set({ openingUnitCost: e.target.value })}
                />
              </div>
            </>
          )}
          {editing && (
            <div className="space-y-1.5">
              <Label htmlFor="si-active">Status</Label>
              <Select
                id="si-active"
                value={form.isActive ? "active" : "inactive"}
                onChange={(e) => set({ isActive: e.target.value === "active" })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="si-notes">Notes</Label>
          <Textarea id="si-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Item"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
