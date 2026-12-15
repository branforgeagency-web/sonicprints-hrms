import type { UserRole } from "@/lib/permissions/roles";

/** Every user-extendable dropdown in the app. Shared by server and client. */
export const LIST_KINDS = [
  "expense-category",
  "leave-type",
  "employment-type",
  "department",
  "designation",
  "customer-type",
  "uom",
  "machine",
  "expense-head",
  "print-type",
] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export interface ListKindConfig {
  title: string;
  /** slug: stored as "full-time" and shown as a label; label: stored exactly as shown. */
  valueMode: "slug" | "label";
  defaults: Array<{ value: string; label: string; locked?: boolean }>;
  /** Roles allowed to add new values (default: everyone signed in). */
  addRoles?: UserRole[];
  where: string;
}

const l = (labels: string[]) => labels.map((x) => ({ value: x, label: x }));

export const LIST_CONFIG: Record<ListKind, ListKindConfig> = {
  "expense-category": {
    title: "Expense Claim Categories",
    valueMode: "slug",
    where: "Expense Claims",
    defaults: [
      { value: "materials", label: "Materials" },
      { value: "equipment", label: "Equipment" },
      { value: "travel", label: "Travel" },
      { value: "utilities", label: "Utilities" },
      { value: "marketing", label: "Marketing" },
      { value: "maintenance", label: "Maintenance" },
      { value: "other", label: "Other" },
    ],
  },
  "leave-type": {
    title: "Leave Types",
    valueMode: "slug",
    where: "Leave Management",
    addRoles: ["admin", "hr"],
    defaults: [
      { value: "casual", label: "Casual" },
      { value: "sick", label: "Sick" },
      { value: "annual", label: "Annual", locked: true },
      { value: "maternity", label: "Maternity" },
      { value: "paternity", label: "Paternity" },
      { value: "unpaid", label: "Unpaid", locked: true },
    ],
  },
  "employment-type": {
    title: "Employment Types",
    valueMode: "slug",
    where: "Employees",
    addRoles: ["admin", "hr"],
    defaults: [
      { value: "full-time", label: "Full-time" },
      { value: "part-time", label: "Part-time" },
      { value: "contract", label: "Contract" },
      { value: "intern", label: "Intern" },
    ],
  },
  department: {
    title: "Departments",
    valueMode: "label",
    where: "Employees",
    addRoles: ["admin", "hr"],
    defaults: l(["Administration", "Production", "Design", "Sales", "Accounts"]),
  },
  designation: {
    title: "Designations",
    valueMode: "label",
    where: "Employees",
    addRoles: ["admin", "hr"],
    defaults: l(["Manager", "Print Operator", "Designer", "Sales Executive", "Accountant"]),
  },
  "customer-type": {
    title: "Customer Types",
    valueMode: "label",
    where: "Daily Sales, Payments, Customer Credits",
    defaults: l(["Agent", "Regular Customer", "TF", "Customer", "Walk-in", "Google", "Referral", "Staff"]),
  },
  uom: {
    title: "Units of Measure (UOM)",
    valueMode: "label",
    where: "Daily Sales, Products",
    defaults: l(["NOS", "SQFT", "SET", "BOOK", "PKT", "MTR"]),
  },
  machine: {
    title: "Machines / Sources",
    valueMode: "label",
    where: "Products",
    defaults: l(["C4080", "AP 2100", "POUCH LAMINATION", "SONIC"]),
  },
  "expense-head": {
    title: "Daily Expense Heads",
    valueMode: "label",
    where: "Daily Expenses",
    defaults: l([
      "Transport & Courier",
      "Travel Allowance",
      "Repairs & Maintenance",
      "Consumables",
      "Bills & Utilities",
      "Customer Refund",
      "Samples & Promotion",
      "Other",
    ]),
  },
  "print-type": {
    title: "Order Print Types",
    valueMode: "label",
    where: "Orders",
    defaults: l(["Digital Print", "Offset Print", "Flex Print", "Sticker", "Visiting Card", "Lamination"]),
  },
};

export const listKey = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();
export const listSlug = (s: string) =>
  s.trim().toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
