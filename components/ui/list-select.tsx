"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { ListKind } from "@/lib/lists";

export interface ListEntry {
  _id: string | null;
  value: string;
  label: string;
  locked: boolean;
  inUse: number;
}
export interface ListData {
  title: string;
  canAdd: boolean;
  options: ListEntry[];
}
export type ListsMap = Partial<Record<ListKind, ListData>>;

/** Loads one or more Dropdown Lists; reload() after adding. */
export function useLists(kinds: readonly ListKind[]) {
  const key = kinds.join(",");
  const [lists, setLists] = React.useState<ListsMap>({});
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/lists?kinds=${key}`);
        if (res.ok && !cancelled) setLists((await res.json()).lists ?? {});
      } catch {
        /* keep previous lists */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, version]);
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);
  const labelOf = React.useCallback(
    (kind: ListKind, value: string) => lists[kind]?.options.find((o) => o.value === value)?.label ?? value,
    [lists]
  );
  return { lists, reload, labelOf };
}

const ADD_NEW = "__add_new__";

/**
 * Dropdown backed by a Dropdown List, with "+ Add new…" at the bottom for people allowed to add.
 * Picking it turns the dropdown into a text box; the new value is saved for everyone and selected.
 */
export function ListSelect({
  id,
  kind,
  value,
  onChange,
  list,
  onAdded,
  placeholder,
  required,
  allowEmpty,
  emptyLabel,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  kind: ListKind;
  value: string;
  onChange: (value: string) => void;
  list: ListData | undefined;
  onAdded: () => void;
  placeholder?: string;
  required?: boolean;
  /** Offer a blank choice (e.g. optional fields or "All" filters). */
  allowEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [adding, setAdding] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const options = list?.options ?? [];
  const noun = (list?.title ?? "option").replace(/s$/, "").toLowerCase();
  // Keep showing a current value even if it is not in the list (old records).
  const shown = !value || options.some((o) => o.value === value) ? options : [...options, { _id: null, value, label: value, locked: false, inUse: 0 }];

  async function save() {
    const label = draft.trim();
    if (!label) return;
    setSaving(true);
    try {
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, label }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not add");
        return;
      }
      toast.success(`"${json.option.label}" added`);
      onAdded();
      onChange(json.option.value);
      setDraft("");
      setAdding(false);
    } finally {
      setSaving(false);
    }
  }

  if (adding) {
    return (
      <div className="flex gap-1.5">
        <Input
          id={id}
          autoFocus
          maxLength={60}
          placeholder={`New ${noun}`}
          aria-label={`New ${noun}`}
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
      className={className}
      aria-label={ariaLabel}
      required={required}
      value={value}
      onChange={(e) => {
        if (e.target.value === ADD_NEW) {
          setDraft("");
          setAdding(true);
        } else onChange(e.target.value);
      }}
    >
      {(allowEmpty || !value) && (
        <option value="" disabled={!allowEmpty}>
          {allowEmpty ? emptyLabel ?? "—" : placeholder ?? `Select ${noun}…`}
        </option>
      )}
      {shown.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {list?.canAdd && <option value={ADD_NEW}>+ Add new {noun}…</option>}
    </Select>
  );
}
