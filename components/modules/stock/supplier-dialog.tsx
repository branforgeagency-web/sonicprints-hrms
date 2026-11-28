"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/dialog";
import { sendJson, type SupplierRow } from "./types";

const EMPTY = {
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  gstNumber: "",
  address: "",
  notes: "",
  isActive: true,
};

export function SupplierDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: SupplierRow | null;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState(EMPTY);
  const [saving, setSaving] = React.useState(false);
  const [lastKey, setLastKey] = React.useState<string | null>(null);

  const key = open ? editing?._id ?? "new" : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      setForm(
        editing
          ? {
              name: editing.name,
              contactPerson: editing.contactPerson || "",
              phone: editing.phone || "",
              email: editing.email || "",
              gstNumber: editing.gstNumber || "",
              address: editing.address || "",
              notes: editing.notes || "",
              isActive: editing.isActive,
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
      const { ok, data } = editing
        ? await sendJson(`/api/stock/suppliers/${editing._id}`, "PATCH", form)
        : await sendJson("/api/stock/suppliers", "POST", form);
      if (!ok) {
        toast.error(data.error || "Failed to save supplier");
        return;
      }
      toast.success(editing ? "Supplier updated" : "Supplier added");
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog open={open} onClose={onClose} title={editing ? "Edit Supplier" : "Add Supplier"}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sp-name">Supplier / Company Name</Label>
            <Input id="sp-name" required value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-contact">Contact Person</Label>
            <Input id="sp-contact" value={form.contactPerson} onChange={(e) => set({ contactPerson: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-phone">Phone</Label>
            <Input id="sp-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-email">Email</Label>
            <Input id="sp-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-gst">GST Number</Label>
            <Input id="sp-gst" value={form.gstNumber} onChange={(e) => set({ gstNumber: e.target.value })} />
          </div>
          {editing && (
            <div className="space-y-1.5">
              <Label htmlFor="sp-active">Status</Label>
              <Select
                id="sp-active"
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
          <Label htmlFor="sp-addr">Address</Label>
          <Textarea id="sp-addr" value={form.address} onChange={(e) => set({ address: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-notes">Notes</Label>
          <Input id="sp-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Supplier"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
