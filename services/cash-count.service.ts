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

type DayMoves = { opening: number; received: number; expenses: number; purchases: number };
const NO_MOVES: DayMoves = { opening: 0, received: 0, expenses: 0, purchases: 0 };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Cash movements per day from the registers (cash mode only):
 * opening = Payments with category "opening" (Opening balance), received = all other Payments,
 * expenses = Daily Expenses, purchases = Purchases.
 */
async function cashMovements(from: Date, to: Date) {
  const match = { mode: "cash", date: { $gte: from, $lte: to } };
  const group = { $group: { _id: "$date", total: { $sum: "$amount" } } };
  const [openings, received, purchases, expenses] = await Promise.all([
    Payment.aggregate<{ _id: Date; total: number }>([{ $match: { ...match, category: "opening" } }, group]),
    Payment.aggregate<{ _id: Date; total: number }>([{ $match: { ...match, category: { $ne: "opening" } } }, group]),
    Purchase.aggregate<{ _id: Date; total: number }>([{ $match: match }, group]),
    DailyExpense.aggregate<{ _id: Date; total: number }>([{ $match: match }, group]),
  ]);
  const byDay = new Map<string, DayMoves>();
  const add = (rows: Array<{ _id: Date; total: number }>, field: keyof DayMoves) => {
    for (const r of rows) {
      const k = key(new Date(r._id));
      const cur = byDay.get(k) ?? { ...NO_MOVES };
      cur[field] += r.total;
      byDay.set(k, cur);
    }
  };
  add(openings, "opening");
  add(received, "received");
  add(purchases, "purchases");
  add(expenses, "expenses");
  return byDay;
}

/**
 * Expected cash for one day:
 *   (Today opening cash + Today cash payment received) - (Total cash expenses + Today cash purchase)
 * Opening cash is the day's "Opening balance" cash entry in Payments. If none was entered, it is
 * carried from the previous day's closing (the physical count if there was one, else that day's expected).
 */
function expectedFor(mv: DayMoves, carried: number | null) {
  const hasOpeningEntry = mv.opening > 0;
  const opening = hasOpeningEntry ? mv.opening : carried;
  const expected = opening === null ? null : r2(opening + mv.received - (mv.expenses + mv.purchases));
  return { opening: opening === null ? null : r2(opening), openingFromEntry: hasOpeningEntry, expected };
}

/** Month view: each day's count, the formula parts, the expected cash and the difference. */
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
    opening: number | null;
    openingFromEntry: boolean;
    received: number;
    expenses: number;
    purchases: number;
    cashIn: number;
    cashOut: number;
    expected: number | null;
    difference: number | null;
  }> = [];

  // Closing cash carried into the next day: the physical count when there is one, else the day's expected.
  let carried: number | null = before ? before.total : null;
  if (before) {
    for (let t = before.date.getTime() + DAY; t < start.getTime(); t += DAY) {
      const mv = moves.get(key(new Date(t))) ?? NO_MOVES;
      const e = expectedFor(mv, carried);
      if (e.expected !== null) carried = e.expected;
    }
  }
  for (let t = start.getTime(); t <= last.getTime(); t += DAY) {
    const k = key(new Date(t));
    const mv = moves.get(k) ?? NO_MOVES;
    const count = countByDay.get(k) ?? null;
    const e = expectedFor(mv, carried);
    days.push({
      date: k,
      count,
      opening: e.opening,
      openingFromEntry: e.openingFromEntry,
      received: r2(mv.received),
      expenses: r2(mv.expenses),
      purchases: r2(mv.purchases),
      cashIn: r2(mv.received),
      cashOut: r2(mv.expenses + mv.purchases),
      expected: e.expected,
      difference: count && e.expected !== null ? r2(count.total - e.expected) : null,
    });
    carried = count ? count.total : e.expected;
  }
  return { month, days, previous: before ? { date: key(before.date), total: before.total } : null };
}

/** The most recent count on or before a date (for "Copy previous day"). */
export async function getLastCountBefore(dateStr: string) {
  await connectDB();
  return CashCount.findOne({ date: { $lt: parseBusinessDate(dateStr) } }).sort({ date: -1 }).lean();
}
