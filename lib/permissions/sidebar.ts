import type { UserRole } from "./roles";

/**
 * Every sidebar section the admin can control from the Access Control module.
 * This file is safe to import from client components (no database code).
 *
 * - The admin can turn any unlocked section on or off for any role; pages
 *   and APIs follow that choice (see lib/auth/require-section.ts).
 * - `defaultRoles` is what each role sees before the admin changes anything
 *   (and what "Reset to defaults" goes back to).
 * - `apiPrefixes` are API routes owned only by this section. When the admin
 *   turns a section off for a role, the proxy refuses these APIs for that role.
 *   Shared APIs (used by several screens) are left out.
 * - Admin always keeps every section, so an admin can never lock themselves out.
 * - Dashboard (everyone) and Access Control (admin only) are locked, so a
 *   non-admin can never be given the power to change access.
 */
export type SidebarSectionKey =
  | "dashboard"
  | "employees"
  | "attendance"
  | "leave"
  | "payroll"
  | "clients"
  | "orders"
  | "products"
  | "sales"
  | "payments"
  | "purchases"
  | "daily-expenses"
  | "cash-count"
  | "stock"
  | "expense-claims"
  | "invoices"
  | "reports"
  | "settings"
  | "access-control";

export interface SidebarSectionDef {
  key: SidebarSectionKey;
  label: string;
  /** Route prefix of the section's page. Dashboard uses the role's own dashboard. */
  href: string;
  group: "General" | "HR" | "Business" | "Daily Desk" | "Administration";
  defaultRoles: readonly UserRole[];
  apiPrefixes?: readonly string[];
  /** Locked sections cannot be changed: always exactly `defaultRoles`. */
  locked?: boolean;
}

const ALL: readonly UserRole[] = ["admin", "hr", "manager", "employee"];

export const SIDEBAR_SECTIONS: readonly SidebarSectionDef[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", group: "General", defaultRoles: ALL, locked: true },
  { key: "employees", label: "Employees", href: "/employees", group: "HR", defaultRoles: ["admin", "hr", "manager"] },
  { key: "attendance", label: "Attendance", href: "/attendance", group: "HR", defaultRoles: ALL },
  { key: "leave", label: "Leave Management", href: "/leave-management", group: "HR", defaultRoles: ALL, apiPrefixes: ["/api/leave"] },
  { key: "payroll", label: "Payroll", href: "/payroll", group: "HR", defaultRoles: ["admin"], apiPrefixes: ["/api/payroll"] },
  { key: "clients", label: "Clients", href: "/clients", group: "Business", defaultRoles: ["admin", "manager"], apiPrefixes: ["/api/clients"] },
  { key: "orders", label: "Orders", href: "/orders", group: "Business", defaultRoles: ["admin", "manager"] },
  { key: "products", label: "Products", href: "/products", group: "Business", defaultRoles: ALL, apiPrefixes: ["/api/products"] },
  { key: "sales", label: "Daily Sales", href: "/sales", group: "Daily Desk", defaultRoles: ALL, apiPrefixes: ["/api/credits"] },
  { key: "payments", label: "Payments", href: "/payments", group: "Daily Desk", defaultRoles: ALL, apiPrefixes: ["/api/payments"] },
  { key: "purchases", label: "Daily Purchases", href: "/purchases", group: "Daily Desk", defaultRoles: ALL, apiPrefixes: ["/api/purchases"] },
  { key: "daily-expenses", label: "Daily Expenses", href: "/daily-expenses", group: "Daily Desk", defaultRoles: ALL, apiPrefixes: ["/api/daily-expenses"] },
  { key: "cash-count", label: "Cash Count", href: "/cash-count", group: "Daily Desk", defaultRoles: ALL, apiPrefixes: ["/api/cash-counts"] },
  { key: "stock", label: "Stock", href: "/stock", group: "Business", defaultRoles: ["admin", "manager"], apiPrefixes: ["/api/stock"] },
  { key: "expense-claims", label: "Expense Claims", href: "/expenses", group: "HR", defaultRoles: ALL, apiPrefixes: ["/api/expenses"] },
  { key: "invoices", label: "Invoices", href: "/invoices", group: "Business", defaultRoles: ["admin"], apiPrefixes: ["/api/invoices"] },
  { key: "reports", label: "Reports", href: "/reports", group: "Administration", defaultRoles: ["admin"] },
  { key: "settings", label: "Settings", href: "/settings", group: "Administration", defaultRoles: ["admin"] },
  { key: "access-control", label: "Access Control", href: "/access-control", group: "Administration", defaultRoles: ["admin"], locked: true },
];

export const SIDEBAR_SECTION_KEYS = SIDEBAR_SECTIONS.map((s) => s.key);

export function getSectionDef(key: string): SidebarSectionDef | undefined {
  return SIDEBAR_SECTIONS.find((s) => s.key === key);
}

/** Can this role's checkbox for this section be changed by the admin? */
export function isRoleEditable(section: SidebarSectionDef, role: UserRole): boolean {
  return !section.locked && role !== "admin";
}

/** Section whose page lives at this pathname (dashboard pages excluded). */
export function findSectionByPath(pathname: string): SidebarSectionDef | undefined {
  return SIDEBAR_SECTIONS.find(
    (s) => s.key !== "dashboard" && (pathname === s.href || pathname.startsWith(`${s.href}/`))
  );
}

/** Section that exclusively owns this API path, if any. */
export function findSectionByApiPath(pathname: string): SidebarSectionDef | undefined {
  return SIDEBAR_SECTIONS.find((s) =>
    s.apiPrefixes?.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

/** Role → visible section keys, as stored by the admin (or the defaults). */
export type AccessMatrix = Record<SidebarSectionKey, UserRole[]>;

export function defaultAccessMatrix(): AccessMatrix {
  return Object.fromEntries(
    SIDEBAR_SECTIONS.map((s) => [s.key, [...s.defaultRoles]])
  ) as AccessMatrix;
}

/**
 * Turns stored values into a safe matrix: unknown sections and roles are
 * dropped, missing sections fall back to defaults, locked sections keep their
 * defaults and the admin role is always on.
 */
export function normalizeAccessMatrix(
  stored: Partial<Record<string, readonly string[]>> | null | undefined
): AccessMatrix {
  const out = {} as AccessMatrix;
  for (const s of SIDEBAR_SECTIONS) {
    const raw = stored?.[s.key];
    const roles: UserRole[] = s.locked || !raw
      ? [...s.defaultRoles]
      : ALL.filter((r) => r === "admin" || raw.includes(r));
    out[s.key] = roles;
  }
  return out;
}

export function visibleSectionKeys(matrix: AccessMatrix, role: UserRole): SidebarSectionKey[] {
  return SIDEBAR_SECTIONS.filter((s) => matrix[s.key]?.includes(role)).map((s) => s.key);
}
