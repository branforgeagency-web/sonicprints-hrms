"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Red bin button for a table row: confirms, calls DELETE on `url`, shows the server's
 * reason if it refuses (e.g. "has stock history"), then calls onDeleted.
 */
export function RowDeleteButton({
  url,
  label,
  extraWarning,
  onDeleted,
  disabled,
}: {
  url: string;
  /** What is being deleted, e.g. "sale SP/S/26-27/010". */
  label: string;
  /** Extra line in the confirmation, e.g. what else will be undone. */
  extraWarning?: string;
  onDeleted: () => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = React.useState(false);

  async function run(e: React.MouseEvent) {
    e.stopPropagation();
    if (!window.confirm(`Delete ${label}?${extraWarning ? `\n\n${extraWarning}` : ""}\n\nThis cannot be undone.`)) return;
    setBusy(true);
    try {
      const res = await fetch(url, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not delete");
        return;
      }
      toast.success("Deleted");
      onDeleted();
    } catch {
      toast.error("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
      aria-label={`Delete ${label}`}
      title="Delete"
      disabled={busy || disabled}
      onClick={run}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}
