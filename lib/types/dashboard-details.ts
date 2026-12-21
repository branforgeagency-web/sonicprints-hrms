export const ADMIN_CARD_KEYS = [
  "sales-month",
  "expenses-month",
  "gross-revenue",
  "net-revenue",
  "employees",
  "present-today",
  "active-orders",
  "collected-revenue",
  "today-sales",
  "pending-leaves",
  "pending-expenses",
  "low-stock",
] as const;

export type AdminCardKey = (typeof ADMIN_CARD_KEYS)[number];

export type DetailTone = "default" | "emerald" | "rose" | "amber" | "muted" | "bold";

export interface DetailSummaryItem {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "emerald" | "rose" | "amber";
}

export interface DetailTableCell {
  text: string;
  tone?: DetailTone;
}

export interface DetailTable {
  title: string;
  emptyText: string;
  columns: string[];
  rows: Array<{
    id: string;
    cells: DetailTableCell[];
  }>;
}

export interface AdminCardDetailsResponse {
  card: AdminCardKey;
  title: string;
  description: string;
  formula?: string;
  summary: DetailSummaryItem[];
  links: Array<{ label: string; href: string }>;
  tables: DetailTable[];
}
