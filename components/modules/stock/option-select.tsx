"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { sendJson, type StockOptionRow } from "./types";

const ADD_NEW = "__add_new__";

/**
 * Dropdown for a user-editable list (category / unit) with an "+ Add new…" entry.
 * Picking it swaps the select for a text box; the new value is saved and selected.
 */
export function OptionSelect({
  id,
  kind,
  value,
  options,
  onChange,
  onAdded,
  placeholder,
}: {
  id: string;
  kind: "category" | "unit";
  value: string;
  options: StockOptionRow[];
  onChange: (value: string) => void;
  onAdded: () => void;
  placeholder?: string;
}) {
  const [adding, setAdding] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const noun = kind === "category" ? "category" : "unit";

  // Keep showing the current value even if it was hidden from the list later.
  const list = options.some((o) => o.value === value) || !value
    ? options
    : [...options, { _id: value, kind, value, label: value, isActive: false, itemCount: 0 }];

  async function save() {
    const label = draft.trim();
    if (!label) return;
    setSaving(true);
    const { ok, data } = await sendJson("/api/stock/options", "POST", { kind, label });
    setSaving(false);
    if (!ok) {
      toast.error(data.error || `Could not add ${noun}`);
      return;
    }
    const option = data.option as { value: string; label: string };
    toast.success(`${kind === "category" ? "Category" : "Unit"} "${option.label}" added`);
    onAdded();
    onChange(option.value);
    setDraft("");
    setAdding(false);
  }

  if (adding) {
    return (
      <div className="flex gap-1.5">
        <Input
          id={id}
          autoFocus
          maxLength={40}
          placeholder={kind === "category" ? "e.g. Sticker" : "e.g. packets"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setAdding(false);
            }
          }}
        />
        <Button type="button" size="icon" onClick={save} disabled={saving || !draft.trim()} aria-label={`Save new ${noun}`}>
          <Check className="h-4 w-4" />
        </Button>
        <Button type="button" size="icon" variant="outline" onClick={() => setAdding(false)} aria-label="Cancel">
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <Select
      id={id}
      value={value}
      onChange={(e) => {
        if (e.target.value === ADD_NEW) {
          setDraft("");
          setAdding(true);
        } else {
          onChange(e.target.value);
        }
      }}
    >
      {!value && (
        <option value="" disabled>
          {placeholder ?? `Select ${noun}…`}
        </option>
      )}
      {list.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      <option value={ADD_NEW}>+ Add new {noun}…</option>
    </Select>
  );
}

