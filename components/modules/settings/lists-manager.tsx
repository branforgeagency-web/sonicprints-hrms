"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { LIST_CONFIG, LIST_KINDS, type ListKind } from "@/lib/lists";
import { ListSelect, useLists } from "@/components/ui/list-select";
import { RowDeleteButton } from "@/components/ui/row-delete-button";
import { cn } from "@/lib/utils";

/** Admin: every Dropdown List in one place — add values, remove unused ones. */
export function ListsManager() {
  const { lists, reload } = useLists(LIST_KINDS);
  const [kind, setKind] = React.useState<ListKind>("customer-type");
  const list = lists[kind];

  return (
    <div className="rounded-xl border border-[#e5e2dc] bg-white">
      <div className="border-b border-[#e5e2dc] px-5 py-4">
        <h2 className="text-lg font-semibold text-[#0d1f14]">Dropdown Lists</h2>
        <p className="text-sm text-[#5c665e]">
          Values offered in dropdowns across the app. Staff can add new ones from the dropdown itself (&ldquo;+ Add new…&rdquo;);
          remove mistakes here. Values used by records, and built-in ones, can&apos;t be removed.
        </p>
      </div>
      <div className="grid md:grid-cols-[240px_1fr]">
        <nav className="border-b border-[#e5e2dc] p-2 md:border-b-0 md:border-r" aria-label="Lists">
          {LIST_KINDS.map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={cn(
                "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                k === kind ? "bg-[#0d1f14] text-white" : "text-[#465249] hover:bg-[#f5f3ee]"
              )}
            >
              <span>{LIST_CONFIG[k].title}</span>
              <span className={cn("text-xs", k === kind ? "text-white/70" : "text-[#9aa29c]")}>{lists[k]?.options.length ?? ""}</span>
            </button>
          ))}
        </nav>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#7a837c]">Used in: {LIST_CONFIG[kind].where}</div>
            <div className="w-64">
              <ListSelect kind={kind} value="" onChange={() => undefined} list={list} onAdded={reload} placeholder="Add a value…" aria-label="Add a value" />
            </div>
          </div>
          <ul className="max-h-[420px] divide-y divide-[#efece6] overflow-auto rounded-lg border border-[#e5e2dc]">
            {(list?.options ?? []).map((o) => (
              <li key={o.value} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                <span className="flex items-center gap-2">
                  {o.label}
                  {o.locked && (
                    <span title="Built in — used by calculations" className="text-[#9aa29c]">
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span className="text-xs text-[#9aa29c]">{o.inUse ? `${o.inUse} record${o.inUse === 1 ? "" : "s"}` : "unused"}</span>
                </span>
                {o._id && !o.locked && !o.inUse ? (
                  <RowDeleteButton url={`/api/lists/${o._id}`} label={`"${o.label}" from ${LIST_CONFIG[kind].title}`} onDeleted={reload} />
                ) : (
                  <span className="h-8 w-8" />
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
