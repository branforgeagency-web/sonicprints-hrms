import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { DailyExpense } from "@/models/DailyExpense";
import { Employee } from "@/models/Employee";
import { nextSequence } from "@/models/Counter";
import { AppError } from "@/lib/utils/errors";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import { searchRegex } from "@/lib/utils/regex";
import type { DailyExpenseInput } from "@/lib/validations/schemas";
import { financialYearOf } from "@/services/sales.service";

const round2 = (n: number) => Math.round(n * 100) / 100;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const EXPENSE_PREFIX = "SP/DE";

export const DEFAULT_EXPENSE_HEADS = [
  "Transport & Courier",
  "Travel Allowance",
  "Repairs & Maintenance",
  "Consumables",
  "Bills & Utilities",
  "Customer Refund",
  "Samples & Promotion",
  "Other",
];

export async function createDailyExpense(input: DailyExpenseInput, user: { employeeId: string; canManage: boolean }) {
  await connectDB();
  const date = parseBusinessDate(input.date);
  if (Number.isNaN(date.getTime())) throw new AppError("Invalid date.");
  if (date.getTime() > businessDate().getTime()) throw new AppError("Expense date cannot be in the future.");
  const amount = round2(input.amount);
  if (input.gstType === "gst" && input.gstAmount > amount) throw new AppError("GST amount is more than the total.");

  const staffId = user.canManage && input.staffId ? input.staffId : user.employeeId;
  const staff = mongoose.isValidObjectId(staffId) ? await Employee.findById(staffId).select("name").lean() : null;
  if (!staff) throw new AppError("Staff member not found.");

  const fy = financialYearOf(date);
  const mon = MONTHS[date.getUTCMonth()];
  const seq = await nextSequence(`daily-expense:${fy}:${mon}`);
  const expense = await DailyExpense.create({
    expenseNumber: `${EXPENSE_PREFIX}/${fy}/${mon}-${String(seq).padStart(3, "0")}`,
    financialYear: fy,
    monthCode: mon,
    date,
    head: input.head,
    particulars: input.particulars,
    mode: input.mode,
    amount,
    gstType: input.gstType,
    gstAmount: input.gstType === "gst" ? round2(input.gstAmount) : 0,
    staffName: input.staffName,
    forCustomer: input.forCustomer,
    notes: input.notes,
    paidBy: staff._id,
    paidByName: staff.name,
    createdBy: user.employeeId,
  });
  return expense.toObject();
}

export async function updateDailyExpense(id: string, input: Record<string, unknown>) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const update = { ...input };
  if (input.gstType === "non-gst") update.gstAmount = 0;
  return DailyExpense.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
}

export async function deleteDailyExpense(id: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  return DailyExpense.findByIdAndDelete(id).lean();
}

export interface DailyExpenseFilters {
  from?: string;
  to?: string;
  mode?: string;
  head?: string;
  gstType?: string;
  search?: string;
}

export function readDailyExpenseFilters(sp: URLSearchParams): DailyExpenseFilters {
  return {
    from: sp.get("from") || undefined,
    to: sp.get("to") || undefined,
    mode: sp.get("mode") || undefined,
    head: sp.get("head") || undefined,
    gstType: sp.get("gstType") || undefined,
    search: sp.get("search") || undefined,
  };
}

export async function listDailyExpenses(filters: DailyExpenseFilters, onlyStaffId?: string) {
  await connectDB();
  const query: Record<string, unknown> = {};
  const range: Record<string, Date> = {};
  if (filters.from) range.$gte = parseBusinessDate(filters.from);
  if (filters.to) range.$lte = parseBusinessDate(filters.to);
  if (Object.keys(range).length) query.date = range;
  if (filters.mode && filters.mode !== "all") query.mode = filters.mode;
  if (filters.head && filters.head !== "all") query.head = filters.head;
  if (filters.gstType && filters.gstType !== "all") query.gstType = filters.gstType;
  if (onlyStaffId && mongoose.isValidObjectId(onlyStaffId)) query.paidBy = new mongoose.Types.ObjectId(onlyStaffId);
  if (filters.search?.trim()) {
    const rx = searchRegex(filters.search);
    query.$or = [{ particulars: rx }, { expenseNumber: rx }, { staffName: rx }, { forCustomer: rx }, { notes: rx }];
  }
  const [expenses, byMode, byHead] = await Promise.all([
    DailyExpense.find(query).sort({ date: 1, expenseNumber: 1 }).limit(5000).lean(),
    DailyExpense.aggregate<{ _id: string; total: number; count: number; gst: number }>([
      { $match: query },
      { $group: { _id: "$mode", total: { $sum: "$amount" }, count: { $sum: 1 }, gst: { $sum: "$gstAmount" } } },
    ]),
    DailyExpense.aggregate<{ _id: string; total: number; count: number }>([
      { $match: query },
      { $group: { _id: "$head", total: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $sort: { total: -1 } },
    ]),
  ]);
  const pick = (m: string) => round2(byMode.find((r) => r._id === m)?.total ?? 0);
  return {
    expenses,
    totals: {
      count: byMode.reduce((a, r) => a + r.count, 0),
      total: round2(byMode.reduce((a, r) => a + r.total, 0)),
      cash: pick("cash"),
      upi: pick("upi"),
      neft: pick("neft"),
      gst: round2(byMode.reduce((a, r) => a + r.gst, 0)),
    },
    byHead: byHead.map((h) => ({ ...h, total: round2(h.total) })),
  };
}

export async function getExpenseHeads() {
  await connectDB();
  const used = await DailyExpense.distinct("head", { head: { $ne: "" } });
  return [...new Set([...DEFAULT_EXPENSE_HEADS, ...used])];
}
