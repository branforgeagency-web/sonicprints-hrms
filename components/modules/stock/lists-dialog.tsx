"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { sendJson, type StockOptionRow, type StockOptionsData } from "./types";
import { OptionSelect } from "./option-select";

/** Admin view of the category / unit lists: see usage, add, and remove unused values. */
export function ListsDialog({
  open,
  onClose,
  options,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  options: StockOptionsData;
  onChanged: () => void;
}) {
  const [busy, setBusy] = React.useState<string | null>(null);

  async function remove(o: StockOptionRow) {
    setBusy(o._id);
    const { ok, data } = await sendJson(`/api/stock/options/${o._id}`, "DELETE");
    setBusy(null);
    if (!ok) {
      toast.error(data.error || "Could not remove");
      return;
    }
    toast.success(`"${o.label}" removed`);
    onChanged();
  }

  const section = (title: string, kind: "category" | "unit", list: StockOptionRow[]) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#0d1f14]">{title}</h3>
        <div className="w-48">
          <OptionSelect
            id={`add-${kind}`}
            kind={kind}
            value=""
            options={[]}
            onChange={() => undefined}
            onAdded={onChanged}
            placeholder={`Add ${kind}…`}
          />
        </div>
      </div>
      <ul className="max-h-60 divide-y divide-[#efece6] overflow-auto rounded-lg border border-[#e5e2dc]">
        {list.map((o) => (
          <li key={o._id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
            <span>
              {o.label}
              <span className="ml-2 text-xs text-[#7a837c]">
                {o.itemCount ? `${o.itemCount} item${o.itemCount === 1 ? "" : "s"}` : "unused"}
              </span>
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={o.itemCount > 0 || busy === o._id}
              title={o.itemCount > 0 ? "In use by stock items" : `Remove ${o.label}`}
              aria-label={`Remove ${o.label}`}
              onClick={() => remove(o)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Manage Stock Lists"
      description="Categories and units shown in the stock item dropdowns. Values in use can't be removed."
    >
      <div className="space-y-5">
        {section("Categories", "category", options.categories)}
        {section("Units", "unit", options.units)}
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
