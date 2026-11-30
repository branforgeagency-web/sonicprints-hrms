import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { Payment, type PaymentMode } from "@/models/Payment";
import { Sale } from "@/models/Sale";
import { Employee } from "@/models/Employee";
import { nextSequence } from "@/models/Counter";
import { AppError } from "@/lib/utils/errors";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import { searchRegex } from "@/lib/utils/regex";
import type { PaymentInput } from "@/lib/validations/schemas";
import { adjustCredit, getCreditBalance } from "@/services/credits.service";
import { changeSalePayment, customerNameRegex, financialYearOf } from "@/services/sales.service";

const round2 = (n: number) => Math.round(n * 100) / 100;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const PAYMENT_PREFIX = "SP/P";

type Undo = () => Promise<unknown>;
async function rollback(undo: Undo[]) {
  for (const step of undo.reverse()) {
    try {
      await step();
    } catch (e) {
      console.error("[Payments] rollback step failed", e);
    }
  }
}

function checkDate(value: string) {
  const d = parseBusinessDate(value);
  if (Number.isNaN(d.getTime())) throw new AppError("Invalid date.");
  if (d.getTime() > businessDate().getTime()) throw new AppError("Payment date cannot be in the future.");
  return d;
}

export async function createPayment(input: PaymentInput, user: { employeeId: string; canManage: boolean }) {
  await connectDB();
  const date = checkDate(input.date);
  const amount = round2(input.amount);
  const isCustomer = input.category === "customer";
  if (isCustomer && !input.customerName.trim()) throw new AppError("Customer name is required for a customer payment.");

  // Who received it
  const staffId = user.canManage && input.staffId ? input.staffId : user.employeeId;
  const staff = mongoose.isValidObjectId(staffId) ? await Employee.findById(staffId).select("name").lean() : null;
  if (!staff) throw new AppError("Staff member not found.");

  // Allocations to this customer's unpaid sales
  const allocations = isCustomer ? input.allocations.filter((a) => a.amount > 0) : [];
  const allocated = round2(allocations.reduce((a, x) => a + x.amount, 0));
  if (allocated > amount + 0.001) throw new AppError("Amount applied to sales is more than the payment.");
  const saleDocs = allocations.length
    ? await Sale.find({ _id: { $in: allocations.map((a) => a.saleId) } }).select("saleNumber customerName balance").lean()
    : [];
  const nameRx = isCustomer ? customerNameRegex(input.customerName) : null;
  for (const a of allocations) {
    const sale = saleDocs.find((s) => String(s._id) === a.saleId);
    if (!sale) throw new AppError("One of the selected sales no longer exists. Reload and try again.");
    if (nameRx && !nameRx.test(sale.customerName)) throw new AppError(`${sale.saleNumber} belongs to another customer.`);
    if (a.amount > sale.balance + 0.001) {
      throw new AppError(`${sale.saleNumber} has only ₹${sale.balance.toFixed(2)} due.`);
    }
  }
  const creditAdded = isCustomer && input.keepRestAsCredit ? round2(amount - allocated) : 0;

  const fy = financialYearOf(date);
  const mon = MONTHS[date.getUTCMonth()];
  const seq = await nextSequence(`payment:${fy}:${mon}`);
  const paymentNumber = `${PAYMENT_PREFIX}/${fy}/${mon}-${String(seq).padStart(3, "0")}`;
  const paymentId = new mongoose.Types.ObjectId();
  const undo: Undo[] = [];

  try {
    for (const a of allocations) {
      const ok = await changeSalePayment(a.saleId, input.mode as PaymentMode, a.amount, date);
      const sale = saleDocs.find((s) => String(s._id) === a.saleId)!;
      if (!ok) throw new AppError(`${sale.saleNumber} was just updated by someone else. Reload and try again.`);
      undo.push(() => changeSalePayment(a.saleId, input.mode as PaymentMode, -a.amount, null));
    }
    if (creditAdded > 0) {
      await adjustCredit(
        { name: input.customerName, customerType: input.customerType, amount: creditAdded, note: `Advance received ${paymentNumber}` },
        user.employeeId
      );
      undo.push(() =>
        adjustCredit({ name: input.customerName, amount: -creditAdded, note: `Payment ${paymentNumber} not saved` }, user.employeeId)
      );
    }
    const payment = await Payment.create({
      _id: paymentId,
      paymentNumber,
      financialYear: fy,
      monthCode: mon,
      date,
      category: input.category,
      customerName: isCustomer ? input.customerName.trim() : "",
      customerType: isCustomer ? input.customerType : "",
      particulars: input.particulars,
      mode: input.mode,
      amount,
      invoiceMonths: input.invoiceMonths.length ? input.invoiceMonths : [date.toISOString().slice(0, 7)],
      reference: input.reference,
      allocations: allocations.map((a) => ({
        sale: new mongoose.Types.ObjectId(a.saleId),
        saleNumber: saleDocs.find((s) => String(s._id) === a.saleId)!.saleNumber,
        amount: round2(a.amount),
      })),
      creditAdded,
      notes: input.notes,
      receivedBy: staff._id,
      receivedByName: staff.name,
      createdBy: user.employeeId,
    });
    return payment.toObject();
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

/** Delete a payment and undo what it did to sales balances and customer credit. */
export async function deletePayment(id: string, userId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const p = await Payment.findById(id).lean();
  if (!p) return null;

  if (p.creditAdded > 0) {
    const { balance } = await getCreditBalance(p.customerName);
    if (balance + 0.001 < p.creditAdded) {
      throw new AppError(
        `₹${p.creditAdded.toFixed(2)} of this payment was kept as credit, but ${p.customerName} has already used some of it ` +
          `(₹${balance.toFixed(2)} left). Reduce or reverse those sales first.`
      );
    }
  }

  const undo: Undo[] = [];
  try {
    for (const a of p.allocations) {
      const exists = await Sale.exists({ _id: a.sale });
      if (!exists) continue; // sale was deleted since; nothing to undo there
      const ok = await changeSalePayment(a.sale, p.mode, -a.amount, null);
      if (!ok) {
        throw new AppError(
          `${a.saleNumber} was edited after this payment, so it can't be undone automatically. Fix that sale's payment first.`
        );
      }
      undo.push(() => changeSalePayment(a.sale, p.mode, a.amount, p.date));
    }
    if (p.creditAdded > 0) {
      await adjustCredit({ name: p.customerName, amount: -p.creditAdded, note: `Payment ${p.paymentNumber} deleted` }, userId);
      undo.push(() =>
        adjustCredit({ name: p.customerName, amount: p.creditAdded, note: `Delete of ${p.paymentNumber} not completed` }, userId)
      );
    }
    await Payment.deleteOne({ _id: p._id });
    return p;
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

export interface PaymentFilters {
  from?: string;
  to?: string;
  mode?: string;
  category?: string;
  search?: string;
}

export function readPaymentFilters(sp: URLSearchParams): PaymentFilters {
  return {
    from: sp.get("from") || undefined,
    to: sp.get("to") || undefined,
    mode: sp.get("mode") || undefined,
    category: sp.get("category") || undefined,
    search: sp.get("search") || undefined,
  };
}

export async function listPayments(filters: PaymentFilters, onlyStaffId?: string) {
  await connectDB();
  const query: Record<string, unknown> = {};
  const range: Record<string, Date> = {};
  if (filters.from) range.$gte = parseBusinessDate(filters.from);
  if (filters.to) range.$lte = parseBusinessDate(filters.to);
  if (Object.keys(range).length) query.date = range;
  if (filters.mode && filters.mode !== "all") query.mode = filters.mode;
  if (filters.category && filters.category !== "all") query.category = filters.category;
  if (onlyStaffId && mongoose.isValidObjectId(onlyStaffId)) query.receivedBy = new mongoose.Types.ObjectId(onlyStaffId);
  if (filters.search?.trim()) {
    const rx = searchRegex(filters.search);
    query.$or = [{ particulars: rx }, { customerName: rx }, { paymentNumber: rx }, { reference: rx }];
  }
  const [payments, byMode] = await Promise.all([
    Payment.find(query).sort({ date: 1, paymentNumber: 1 }).limit(5000).lean(),
    Payment.aggregate<{ _id: string; total: number; count: number; applied: number; credit: number }>([
      { $match: query },
      {
        $group: {
          _id: "$mode",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
          applied: { $sum: { $sum: "$allocations.amount" } },
          credit: { $sum: "$creditAdded" },
        },
      },
    ]),
  ]);
  const pick = (m: string) => round2(byMode.find((r) => r._id === m)?.total ?? 0);
  const totals = {
    count: byMode.reduce((a, r) => a + r.count, 0),
    total: round2(byMode.reduce((a, r) => a + r.total, 0)),
    cash: pick("cash"),
    upi: pick("upi"),
    neft: pick("neft"),
    applied: round2(byMode.reduce((a, r) => a + r.applied, 0)),
    credit: round2(byMode.reduce((a, r) => a + r.credit, 0)),
  };
  return { payments, totals };
}

/** "Rs. 5211 - SP/P/26-27/OCT-001 Dated 01/Oct/2026" */
export function transactionText(p: { amount: number; paymentNumber: string; date: Date | string }) {
  const d = new Date(p.date);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  const amt = Number.isInteger(p.amount) ? String(p.amount) : p.amount.toFixed(2);
  return `Rs. ${amt} - ${p.paymentNumber} Dated ${dd}/${mon}/${d.getUTCFullYear()}`;
}

/** ["2026-10","2026-09"] -> "Oct/Sep"; a single month -> "October". */
export function invoiceMonthLabel(months: string[]) {
  const long = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const names = months.map((m) => long[Number(m.slice(5, 7)) - 1]).filter(Boolean);
  return names.length === 1 ? names[0] : names.map((n) => n.slice(0, 3)).join("/");
}
