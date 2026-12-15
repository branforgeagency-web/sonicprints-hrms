import { connectDB } from "@/lib/mongodb/connect";
import { ListOption } from "@/models/ListOption";
import { Expense } from "@/models/Expense";
import { Leave } from "@/models/Leave";
import { Employee } from "@/models/Employee";
import { Sale } from "@/models/Sale";
import { Payment } from "@/models/Payment";
import { CreditAccount } from "@/models/CustomerCredit";
import { Product } from "@/models/Product";
import { DailyExpense } from "@/models/DailyExpense";
import { Order } from "@/models/Order";
import { AppError } from "@/lib/utils/errors";
import { LIST_CONFIG, LIST_KINDS, listKey, listSlug, type ListKind } from "@/lib/lists";
import type { UserRole } from "@/lib/permissions/roles";
import type { Model } from "mongoose";

type Source = { model: Model<never>; field: string };
const m = (model: unknown, field: string): Source => ({ model: model as Model<never>, field });

/** Where each list's values are used (for "in use" counts and to include existing values). */
const SOURCES: Record<ListKind, Source[]> = {
  "expense-category": [m(Expense, "category")],
  "leave-type": [m(Leave, "leaveType")],
  "employment-type": [m(Employee, "employmentType")],
  department: [m(Employee, "department")],
  designation: [m(Employee, "designation")],
  "customer-type": [m(Sale, "customerType"), m(Payment, "customerType"), m(CreditAccount, "customerType")],
  uom: [m(Sale, "uom"), m(Product, "uom")],
  machine: [m(Product, "machine")],
  "expense-head": [m(DailyExpense, "head")],
  "print-type": [m(Order, "printType")],
};

export const isListKind = (k: string): k is ListKind => (LIST_KINDS as readonly string[]).includes(k);

const seeded = new Set<string>();
async function ensureDefaults(kind: ListKind) {
  if (seeded.has(kind)) return;
  const ops = LIST_CONFIG[kind].defaults.map((d) => ({
    updateOne: {
      filter: { kind, key: listKey(d.value) },
      update: {
        $setOnInsert: { kind, key: listKey(d.value), value: d.value, label: d.label },
        $set: { locked: Boolean(d.locked) },
      },
      upsert: true,
    },
  }));
  if (ops.length) await ListOption.bulkWrite(ops, { ordered: false });
  seeded.add(kind);
}

/** How many records use each value (keyed by listKey), with the value as first seen. */
async function usage(kind: ListKind) {
  const found = new Map<string, { n: number; value: string }>();
  for (const src of SOURCES[kind]) {
    const rows = await src.model.aggregate<{ _id: string; n: number }>([
      { $match: { [src.field]: { $nin: [null, ""] } } },
      { $group: { _id: `$${src.field}`, n: { $sum: 1 } } },
    ]);
    for (const r of rows) {
      const k = listKey(String(r._id));
      const cur = found.get(k);
      found.set(k, { n: (cur?.n ?? 0) + r.n, value: cur?.value ?? String(r._id) });
    }
  }
  return found;
}

export interface ListEntry {
  _id: string | null;
  value: string;
  label: string;
  locked: boolean;
  inUse: number;
}

/** Stored options plus any value already used in records (so nothing in use goes missing). */
export async function getList(kind: ListKind): Promise<ListEntry[]> {
  await connectDB();
  await ensureDefaults(kind);
  const [stored, used] = await Promise.all([ListOption.find({ kind }).lean(), usage(kind)]);
  const entries = new Map<string, ListEntry>();
  for (const o of stored) {
    entries.set(o.key, { _id: String(o._id), value: o.value, label: o.label, locked: o.locked, inUse: used.get(o.key)?.n ?? 0 });
  }
  // Values in records that are not in the list yet (e.g. typed before lists existed).
  for (const [k, u] of used) {
    if (!entries.has(k)) entries.set(k, { _id: null, value: u.value, label: u.value, locked: false, inUse: u.n });
  }
  return [...entries.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function canAdd(kind: ListKind, role: UserRole) {
  const roles = LIST_CONFIG[kind].addRoles;
  return !roles || roles.includes(role);
}

export async function addListValue(kind: ListKind, rawLabel: string, role: UserRole) {
  if (!canAdd(kind, role)) throw new AppError("You can't add to this list. Ask Admin or HR.", 403);
  await connectDB();
  await ensureDefaults(kind);
  const label = rawLabel.trim().replace(/\s+/g, " ");
  if (label.length < 1 || label.length > 60) throw new AppError("Enter a name up to 60 characters.");
  const value = LIST_CONFIG[kind].valueMode === "slug" ? listSlug(label) : label;
  if (!value) throw new AppError("Enter a valid name.");
  const key = listKey(value);
  const existing = (await getList(kind)).find((e) => listKey(e.value) === key || listKey(e.label) === listKey(label));
  if (existing) throw new AppError(`"${existing.label}" is already in the list.`, 409);
  const created = await ListOption.create({ kind, value, key, label });
  return { _id: String(created._id), value, label, locked: false, inUse: 0 };
}

export async function removeListValue(id: string) {
  await connectDB();
  const opt = await ListOption.findById(id).lean();
  if (!opt) throw new AppError("Option not found.", 404);
  if (opt.locked) throw new AppError(`"${opt.label}" is built in and used by the app's calculations, so it can't be removed.`);
  if (!isListKind(opt.kind)) throw new AppError("Unknown list.");
  const n = (await usage(opt.kind)).get(opt.key)?.n ?? 0;
  if (n > 0) throw new AppError(`"${opt.label}" is used by ${n} record${n === 1 ? "" : "s"}, so it can't be removed.`, 409);
  await ListOption.deleteOne({ _id: opt._id });
  return { removed: true };
}

/** For lists stored as codes (slug mode): reject values not in the list. */
export async function assertListValue(kind: ListKind, value: string) {
  const list = await getList(kind);
  if (!list.some((e) => e.value === value)) {
    throw new AppError(`"${value}" is not in the ${LIST_CONFIG[kind].title} list. Add it first.`);
  }
}
