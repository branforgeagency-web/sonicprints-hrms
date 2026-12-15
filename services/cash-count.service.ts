import { connectDB } from "@/lib/mongodb/connect";
import { CashCount, COIN_VALUES, NOTE_VALUES } from "@/models/CashCount";
import { Employee } from "@/models/Employee";
import { Payment } from "@/models/Payment";
import { Purchase } from "@/models/Purchase";
import { DailyExpense } from "@/models/DailyExpense";
import { AppError } from "@/lib/utils/errors";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import type { CashCountInput } from "@/lib/validations/schemas";

const DAY = 86_400_000;
const key = (d: Date) => d.toISOString().slice(0, 10);

export function totalsOf(input: Pick<CashCountInput, "notes" | "coins">) {
  const notesTotal = NOTE_VALUES.reduce((a, v) => a + v * (input.notes[String(v) as keyof typeof input.notes] ?? 0), 0);
  const coinsTotal = COIN_VALUES.reduce((a, v) => a + v * (input.coins[String(v) as keyof typeof input.coins] ?? 0), 0);
  return { notesTotal, coinsTotal, total: notesTotal + coinsTotal };
}

export async function saveCashCount(input: CashCountInput, user: { employeeId: string }) {
  await connectDB();
  const date = parseBusinessDate(input.date);
  if (Number.isNaN(date.getTime())) throw new AppError("Invalid date.");
  if (date.getTime() > businessDate().getTime()) throw new AppError("You can't count cash for a future date.");
  const me = await Employee.findById(user.employeeId).select("name").lean();
  if (!me) throw new AppError("Staff member not found.");
  const totals = totalsOf(input);
  return CashCount.findOneAndUpdate(
    { date },
    {
      $set: { notes: input.notes, coins: input.coins, remarks: input.remarks, ...totals, updatedBy: me._id },
      $setOnInsert: { date, countedBy: me._id, countedByName: me.name },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
}

export async function updateCashCount(input: CashCountInput, user: { employeeId: string }) {
  await connectDB();
  const date = parseBusinessDate(input.date);
  if (Number.isNaN(date.getTime())) throw new AppError("Invalid date.");
  if (!(await CashCount.exists({ date }))) return null;
  return saveCashCount(input, user);
}

export async function deleteCashCount(dateStr: string) {
  await connectDB();
  return CashCount.findOneAndDelete({ date: parseBusinessDate(dateStr) }).lean();
}

/** Cash in / out per day from the registers (Payments = in; Purchases + Daily Expenses = out). */
async function cashMovements(from: Date, to: Date) {
  const match = { mode: "cash", date: { $gte: from, $lte: to } };
  const group = { $group: { _id: "$date", total: { $sum: "$amount" } } };
  const [ins, purchases, expenses] = await Promise.all([
    Payment.aggregate<{ _id: Date; total: number }>([{ $match: match }, group]),
    Purchase.aggregate<{ _id: Date; total: number }>([{ $match: match }, group]),
    DailyExpense.aggregate<{ _id: Date; total: number }>([{ $match: match }, group]),
  ]);
  const byDay = new Map<string, { in: number; out: number }>();
  const add = (rows: Array<{ _id: Date; total: number }>, field: "in" | "out") => {
    for (const r of rows) {
      const k = key(new Date(r._id));
      const cur = byDay.get(k) ?? { in: 0, out: 0 };
      cur[field] += r.total;
      byDay.set(k, cur);
    }
  };
  add(ins, "in");
  add(purchases, "out");
  add(expenses, "out");
  return byDay;
}

/**
 * Month view: each day's count, plus what the drawer should hold according to the registers
 * (last count + cash received - cash paid since then) and the difference.
 */
export async function getCashCountMonth(month: string) {
  await connectDB();
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new AppError("Month must be YYYY-MM.");
  const start = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  const end = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0));
  const today = businessDate();
  const last = end.getTime() < today.getTime() ? end : today;

  const [counts, before] = await Promise.all([
    CashCount.find({ date: { $gte: start, $lte: end } }).sort({ date: 1 }).lean(),
    CashCount.findOne({ date: { $lt: start } }).sort({ date: -1 }).lean(),
  ]);
  const moveFrom = before ? new Date(before.date.getTime() + DAY) : start;
  const moves = await cashMovements(moveFrom, end);
  const countByDay = new Map(counts.map((c) => [key(c.date), c]));

  const days: Array<{
    date: string;
    count: (typeof counts)[number] | null;
    cashIn: number;
    cashOut: number;
    expected: number | null;
    difference: number | null;
  }> = [];

  // Running "should hold" figure, reset to the actual count every time cash is counted.
  let base: number | null = before ? before.total : null;
  let running = 0;
  if (before) {
    for (let t = before.date.getTime() + DAY; t < start.getTime(); t += DAY) {
      const mv = moves.get(key(new Date(t)));
      if (mv) running += mv.in - mv.out;
    }
  }
  for (let t = start.getTime(); t <= last.getTime(); t += DAY) {
    const k = key(new Date(t));
    const mv = moves.get(k) ?? { in: 0, out: 0 };
    running += mv.in - mv.out;
    const count = countByDay.get(k) ?? null;
    const expected = base === null ? null : Math.round((base + running) * 100) / 100;
    days.push({
      date: k,
      count,
      cashIn: Math.round(mv.in * 100) / 100,
      cashOut: Math.round(mv.out * 100) / 100,
      expected,
      difference: count && expected !== null ? Math.round((count.total - expected) * 100) / 100 : null,
    });
    if (count) {
      base = count.total;
      running = 0;
    }
  }
  return { month, days, previous: before ? { date: key(before.date), total: before.total } : null };
}

/** The most recent count on or before a date (for "Copy previous day"). */
export async function getLastCountBefore(dateStr: string) {
  await connectDB();
  return CashCount.findOne({ date: { $lt: parseBusinessDate(dateStr) } }).sort({ date: -1 }).lean();
}
