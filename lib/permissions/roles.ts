export type UserRole = "admin" | "hr" | "manager" | "employee";

export const USER_ROLES: readonly UserRole[] = [
  "admin",
  "hr",
  "manager",
  "employee",
] as const;

export type Permission =
  | "dashboard:admin"
  | "dashboard:hr"
  | "dashboard:manager"
  | "dashboard:employee"
  | "employees:read"
  | "employees:write"
  | "employees:delete"
  | "attendance:read_all"
  | "attendance:read_own"
  | "attendance:write"
  | "leave:read_all"
  | "leave:read_own"
  | "leave:approve"
  | "leave:apply"
  | "payroll:read_all"
  | "payroll:write"
  | "clients:read"
  | "clients:write"
  | "orders:read"
  | "orders:write"
  | "projects:read"
  | "projects:write"
  | "tasks:read"
  | "tasks:write"
  | "expenses:read"
  | "expenses:write"
  | "expenses:approve"
  | "invoices:read"
  | "invoices:write"
  | "reports:read"
  | "stock:read"
  | "stock:write"
  | "settings:manage";

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: [
    "dashboard:admin",
    "dashboard:hr",
    "dashboard:manager",
    "dashboard:employee",
    "employees:read",
    "employees:write",
    "employees:delete",
    "attendance:read_all",
    "attendance:read_own",
    "attendance:write",
    "leave:read_all",
    "leave:read_own",
    "leave:approve",
    "leave:apply",
    "payroll:read_all",
    "payroll:write",
    "clients:read",
    "clients:write",
    "orders:read",
    "orders:write",
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "expenses:read",
    "expenses:write",
    "expenses:approve",
    "invoices:read",
    "invoices:write",
    "reports:read",
    "stock:read",
    "stock:write",
    "settings:manage",
  ],
  hr: [
    "dashboard:hr",
    "dashboard:employee",
    "employees:read",
    "employees:write",
    "attendance:read_all",
    "attendance:read_own",
    "attendance:write",
    "leave:read_all",
    "leave:read_own",
    "leave:approve",
    "leave:apply",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "expenses:read",
    "expenses:write",
    "expenses:approve",
  ],
  manager: [
    "dashboard:manager",
    "dashboard:employee",
    "employees:read",
    "attendance:read_all",
    "attendance:read_own",
    "attendance:write",
    "leave:read_all",
    "leave:read_own",
    "leave:approve",
    "leave:apply",
    "clients:read",
    "clients:write",
    "orders:read",
    "orders:write",
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "expenses:read",
    "expenses:write",
    "stock:read",
    "stock:write",
  ],
  employee: [
    "dashboard:employee",
    "attendance:read_own",
    "attendance:write",
    "leave:read_own",
    "leave:apply",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "expenses:read",
    "expenses:write",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getDefaultDashboardPath(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/dashboard/admin";
    case "hr":
      return "/dashboard/hr";
    case "manager":
      return "/dashboard/manager";
    case "employee":
    default:
      return "/dashboard/employee";
  }
}

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  if (pathname.startsWith("/dashboard/admin")) return role === "admin";
  if (pathname.startsWith("/dashboard/hr")) return role === "admin" || role === "hr";
  if (pathname.startsWith("/dashboard/manager"))
    return role === "admin" || role === "manager";
  if (pathname.startsWith("/dashboard/employee")) return true;
  if (
    pathname.startsWith("/settings") ||
    pathname.startsWith("/payroll") ||
    pathname.startsWith("/invoices") ||
    pathname.startsWith("/reports")
  ) {
    return role === "admin";
  }
  if (
    pathname.startsWith("/clients") ||
    pathname.startsWith("/orders") ||
    pathname.startsWith("/stock")
  ) {
    return role === "admin" || role === "manager";
  }
  if (pathname.startsWith("/employees")) {
    return role === "admin" || role === "hr" || role === "manager";
  }
  return true;
}
