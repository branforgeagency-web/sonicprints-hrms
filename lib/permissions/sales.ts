import type { UserRole } from "@/lib/permissions/roles";

/** Everyone can add sales; these roles also see everyone's sales and can edit / delete. */
export const SALES_MANAGER_ROLES: readonly UserRole[] = ["admin", "manager"];
export const canManageSales = (role: UserRole) => SALES_MANAGER_ROLES.includes(role);
