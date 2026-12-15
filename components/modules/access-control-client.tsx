"use client";

import * as React from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader } from "@/components/ui/loader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import {
  SIDEBAR_SECTIONS,
  defaultAccessMatrix,
  isRoleEditable,
  type AccessMatrix,
  type SidebarSectionDef,
  type SidebarSectionKey,
} from "@/lib/permissions/sidebar";

const ROLES: UserRole[] = ["admin", "hr", "manager", "employee"];
const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Admin",
  hr: "HR",
  manager: "Manager",
  employee: "Employee",
};
const GROUPS: SidebarSectionDef["group"][] = ["General", "HR", "Business", "Daily Desk", "Administration"];

function cloneMatrix(m: AccessMatrix): AccessMatrix {
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]])) as AccessMatrix;
}

interface AccessChange {
  section: SidebarSectionKey;
  role: UserRole;
  enabled: boolean;
}

/** Cells that differ between two matrices (only ones the admin may change). */
function diffMatrix(from: AccessMatrix, to: AccessMatrix): AccessChange[] {
  const changes: AccessChange[] = [];
  for (const s of SIDEBAR_SECTIONS) {
    for (const role of ROLES) {
      if (!isRoleEditable(s, role)) continue;
      const before = from[s.key].includes(role);
      const after = to[s.key].includes(role);
      if (before !== after) changes.push({ section: s.key, role, enabled: after });
    }
  }
  return changes;
}

function sameMatrix(a: AccessMatrix, b: AccessMatrix): boolean {
  return SIDEBAR_SECTIONS.every((s) => {
    const x = [...(a[s.key] ?? [])].sort().join(",");
    const y = [...(b[s.key] ?? [])].sort().join(",");
    return x === y;
  });
}

export function AccessControlClient() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [matrix, setMatrix] = React.useState<AccessMatrix | null>(null);
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(0);
  const [previewRole, setPreviewRole] = React.useState<UserRole>("employee");
  // Last matrix confirmed by the server (to roll back a failed save), the
  // latest matrix on screen, and a queue so quick clicks save in order.
  const savedRef = React.useRef<AccessMatrix | null>(null);
  const latestRef = React.useRef<AccessMatrix | null>(null);
  const queueRef = React.useRef<Promise<void>>(Promise.resolve());

  React.useEffect(() => {
    fetch("/api/access-control")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load access control");
        savedRef.current = cloneMatrix(d.matrix);
        latestRef.current = cloneMatrix(d.matrix);
        setMatrix(cloneMatrix(d.matrix));
        setUpdatedAt(d.updatedAt ?? null);
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, []);

  /** Sends only the changed cells to the server (PATCH /api/access-control). */
  async function persist(changes: AccessChange[], next: AccessMatrix, message: string) {
    try {
      const res = await fetch("/api/access-control", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save access control");
      savedRef.current = cloneMatrix(data.matrix);
      // Only take the server's copy if no newer click is waiting to be saved.
      if (latestRef.current && sameMatrix(latestRef.current, next)) {
        latestRef.current = cloneMatrix(data.matrix);
        setMatrix(cloneMatrix(data.matrix));
      }
      setUpdatedAt(data.updatedAt ?? null);
      toast.success(message);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
      if (savedRef.current) {
        latestRef.current = cloneMatrix(savedRef.current);
        setMatrix(cloneMatrix(savedRef.current));
      }
    } finally {
      setPending((n) => n - 1);
    }
  }

  /** Show the change at once, then save it to the server. */
  function apply(next: AccessMatrix, message: string) {
    if (!latestRef.current) return;
    const changes = diffMatrix(latestRef.current, next);
    if (!changes.length) {
      toast.info("Nothing to change");
      return;
    }
    latestRef.current = next;
    setMatrix(next);
    setPending((n) => n + 1);
    queueRef.current = queueRef.current.then(() => persist(changes, next, message));
  }

  function toggle(key: SidebarSectionKey, role: UserRole) {
    if (!latestRef.current) return;
    const next = cloneMatrix(latestRef.current);
    const on = next[key].includes(role);
    next[key] = on ? next[key].filter((r) => r !== role) : [...next[key], role];
    const label = SIDEBAR_SECTIONS.find((s) => s.key === key)?.label ?? key;
    apply(next, `${label} ${on ? "hidden from" : "shown to"} ${ROLE_LABEL[role]}`);
  }

  /** Turn every editable section on or off for one role. */
  function setRoleAll(role: UserRole, on: boolean) {
    if (!latestRef.current) return;
    const next = cloneMatrix(latestRef.current);
    for (const s of SIDEBAR_SECTIONS) {
      if (!isRoleEditable(s, role)) continue;
      const has = next[s.key].includes(role);
      if (on && !has) next[s.key] = [...next[s.key], role];
      if (!on && has) next[s.key] = next[s.key].filter((r) => r !== role);
    }
    apply(next, `All sections ${on ? "shown to" : "hidden from"} ${ROLE_LABEL[role]}`);
  }

  function resetDefaults() {
    if (!window.confirm("Reset every role's sidebar to the built-in defaults?")) return;
    apply(defaultAccessMatrix(), "Access reset to defaults");
  }

  if (loading) return <Loader label="Loading access control..." />;
  if (!matrix) {
    return <p className="text-sm text-[#5c665e]">Access control could not be loaded.</p>;
  }

  const countFor = (role: UserRole) => SIDEBAR_SECTIONS.filter((s) => matrix[s.key].includes(role)).length;
  const previewSections = SIDEBAR_SECTIONS.filter((s) => matrix[s.key].includes(previewRole));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#0d1f14]">
            <ShieldCheck className="h-6 w-6 text-[#b85a14]" />
            Access Control
          </h1>
          <p className="text-sm text-[#5c665e]">
            Choose which sidebar sections each role can see and open. Each switch saves straight away;
            turning a section off hides it from the sidebar and blocks its page for that role.
          </p>
          {updatedAt && (
            <p className="mt-1 text-xs text-[#8a948c]">
              Last saved {new Date(updatedAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs text-[#5c665e]" aria-live="polite">
            {pending > 0 ? (
              <>
                <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#b85a14]" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                All changes saved
              </>
            )}
          </span>
          <Button variant="outline" size="sm" onClick={resetDefaults}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to defaults
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        <Card>
          <CardHeader>
            <CardTitle>Sidebar sections by role</CardTitle>
            <CardDescription>
              <Lock className="mr-1 inline h-3 w-3" />
              Admin always keeps every section. Dashboard is always on for everyone, and Access Control
              stays admin-only. Everything else is your choice for each role.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-y border-[#e5e2dc] bg-[#faf9f6] text-left">
                  <th className="px-5 py-3 font-semibold text-[#0d1f14]">Section</th>
                  {ROLES.map((role) => (
                    <th key={role} className="px-3 py-3 text-center font-semibold text-[#0d1f14]">
                      <div>{ROLE_LABEL[role]}</div>
                      <div className="text-[11px] font-normal text-[#8a948c]">
                        {countFor(role)} visible
                      </div>
                      {role !== "admin" && (
                        <div className="mt-1 flex justify-center gap-2 text-[11px] font-normal">
                          <button
                            type="button"
                            className="cursor-pointer text-[#b85a14] hover:underline"
                            onClick={() => setRoleAll(role, true)}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            className="cursor-pointer text-[#5c665e] hover:underline"
                            onClick={() => setRoleAll(role, false)}
                          >
                            None
                          </button>
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPS.map((group) => {
                const rows = SIDEBAR_SECTIONS.filter((s) => s.group === group);
                if (!rows.length) return null;
                return (
                  <tbody key={group}>
                    <tr>
                      <td
                        colSpan={ROLES.length + 1}
                        className="bg-[#f3f1ec] px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5c665e]"
                      >
                        {group}
                      </td>
                    </tr>
                    {rows.map((s) => (
                      <tr key={s.key} className="border-b border-[#efece6] last:border-0">
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 font-medium text-[#0d1f14]">
                            {s.label}
                            {s.locked && <Badge variant="secondary" className="text-[10px]">Locked</Badge>}
                          </div>
                          <div className="text-xs text-[#8a948c]">{s.key === "dashboard" ? "Own dashboard" : s.href}</div>
                        </td>
                        {ROLES.map((role) => {
                          const on = matrix[s.key].includes(role);
                          const editable = isRoleEditable(s, role);
                          return (
                            <td key={role} className="px-3 py-2.5 text-center">
                              <Toggle
                                checked={on}
                                disabled={!editable}
                                label={`${s.label} for ${ROLE_LABEL[role]}`}
                                onChange={() => toggle(s.key, role)}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </CardContent>
        </Card>

        <Card className="h-fit xl:sticky xl:top-24">
          <CardHeader>
            <CardTitle>Sidebar preview</CardTitle>
            <CardDescription>What this role sees in its sidebar.</CardDescription>
            <div className="flex flex-wrap gap-1 pt-2">
              {ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setPreviewRole(role)}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium",
                    previewRole === role
                      ? "border-[#b85a14] bg-[#b85a14] text-white"
                      : "border-[#e5e2dc] bg-white text-[#0d1f14] hover:bg-[#f5f3ee]"
                  )}
                >
                  {ROLE_LABEL[role]}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-1 rounded-lg bg-[#0d1f14] p-3">
              {previewSections.map((s) => (
                <div key={s.key} className="rounded-md px-3 py-1.5 text-sm text-[#d4ddd6]">
                  {s.label}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Toggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b85a14]",
        checked ? "bg-[#b85a14]" : "bg-[#d6d2c8]",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-4" : "translate-x-0.5"
        )}
      />
    </button>
  );
}
