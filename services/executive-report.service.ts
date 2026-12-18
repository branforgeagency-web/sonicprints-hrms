import { connectDB } from "@/lib/mongodb/connect";
import { NOT_NON_GST } from "@/lib/auth/non-gst";
import { addDays, businessDate, parseBusinessDate } from "@/lib/utils/dates";
import { AppError } from "@/lib/utils/errors";
import { Sale } from "@/models/Sale";
import { Payment } from "@/models/Payment";
import { Purchase } from "@/models/Purchase";
import { DailyExpense } from "@/models/DailyExpense";
import { Expense } from "@/models/Expense";
import { Invoice } from "@/models/Invoice";
import { Order } from "@/models/Order";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { Leave } from "@/models/Leave";
import { StockItem } from "@/models/StockItem";

export interface ExecutiveReportData {
  period: { from: string; to: string };
  sales: {
    count: number;
    subTotal: number;
    gstAmount: number;
    designingCharges: number;
    cuttingCharges: number;
    total: number;
    paid: number;
    balance: number;
    cash: number;
    upi: number;
    neft: number;
    credit: number;
    rows: Array<{
      saleNumber: string;
      date: string;
      customerName: string;
      product: string;
      qty: number;
      total: number;
      paid: number;
      balance: number;
    }>;
  };
  payments: {
    count: number;
    total: number;
    cash: number;
    upi: number;
    neft: number;
  };
  purchases: {
    count: number;
    total: number;
    gstAmount: number;
    rows: Array<{
      purchaseNumber: string;
      date: string;
      supplierName: string;
      particulars: string;
      mode: string;
      amount: number;
    }>;
  };
  dailyExpenses: {
    count: number;
    total: number;
    byHead: Array<{ head: string; total: number; count: number }>;
    rows: Array<{
      expenseNumber: string;
      date: string;
      head: string;
      particulars: string;
      mode: string;
      amount: number;
    }>;
  };
  expenseClaims: { count: number; total: number };
  invoices: {
    paidCount: number;
    paidTotal: number;
    pendingCount: number;
    pendingTotal: number;
  };
  orders: {
    createdCount: number;
    createdTotal: number;
    activeCount: number;
  };
  workforce: {
    activeEmployees: number;
    presentRecords: number;
    approvedLeaves: number;
  };
  stock: {
    totalActive: number;
    lowStockCount: number;
    lowStockItems: Array<{ code: string; name: string; currentQty: number; reorderLevel: number; unit: string }>;
  };
  summary: {
    totalCollections: number;
    totalOutflow: number;
    netCashflow: number;
  };
}

const ymdUTC = (d: Date) => d.toISOString().slice(0, 10);

export async function getExecutiveReportData(fromStr?: string | null, toStr?: string | null): Promise<ExecutiveReportData> {
  await connectDB();
  const today = businessDate();
  const defaultFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  const from = fromStr ? parseBusinessDate(fromStr) : defaultFrom;
  const to = toStr ? parseBusinessDate(toStr) : today;
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new AppError("Invalid report date range.", 400);
  }
  if (from > to) {
    throw new AppError("'From' date must be on or before 'To' date.", 400);
  }
  const toExclusive = addDays(to, 1);
  const dateRange = { $gte: from, $lt: toExclusive };

  const [
    salesRows,
    paymentsAgg,
    purchaseRows,
    dailyExpRows,
    expenseClaimsAgg,
    paidInvoicesAgg,
    pendingInvoicesAgg,
    ordersCreatedAgg,
    activeOrdersCount,
    activeEmployees,
    presentRecords,
    approvedLeaves,
    totalActiveStock,
    lowStockItems,
  ] = await Promise.all([
    Sale.find({ date: dateRange })
      .select("saleNumber date customerName product qty subTotal gstAmount designingCharges cuttingCharges total paid balance cash upi neft credit")
      .sort({ date: 1, createdAt: 1 })
      .lean(),
    Payment.aggregate<{ _id: string; total: number; count: number }>([
      { $match: { date: dateRange } },
      { $group: { _id: "$mode", total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    Purchase.find({ date: dateRange })
      .select("purchaseNumber date supplierName particulars mode amount gstAmount")
      .sort({ date: 1, createdAt: 1 })
      .lean(),
    DailyExpense.find({ date: dateRange })
      .select("expenseNumber date head particulars mode amount")
      .sort({ date: 1, createdAt: 1 })
      .lean(),
    Expense.aggregate<{ total: number; count: number }>([
      { $match: { status: { $in: ["approved", "reimbursed"] }, date: dateRange } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate<{ total: number; count: number }>([
      {
        $match: {
          status: "paid",
          ...NOT_NON_GST,
          $or: [{ paidDate: dateRange }, { paidDate: null, issueDate: dateRange }],
        },
      },
      { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate<{ total: number; count: number }>([
      { $match: { status: { $in: ["sent", "overdue"] }, ...NOT_NON_GST, issueDate: dateRange } },
      { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
    ]),
    Order.aggregate<{ total: number; count: number }>([
      { $match: { createdAt: dateRange } },
      { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
    ]),
    Order.countDocuments({ status: { $in: ["pending", "in-production", "quality-check"] } }),
    Employee.countDocuments({ status: "active" }),
    Attendance.countDocuments({ date: dateRange, status: { $in: ["present", "late", "remote", "half-day"] } }),
    Leave.countDocuments({ status: "approved", startDate: { $lt: toExclusive }, endDate: { $gte: from } }),
    StockItem.countDocuments({ isActive: true }),
    StockItem.find({ isActive: true, $expr: { $lte: ["$currentQty", "$reorderLevel"] } })
      .select("sku name currentQty reorderLevel unit")
      .sort({ currentQty: 1 })
      .limit(25)
      .lean(),
  ]);

  const salesSummary = salesRows.reduce(
    (acc, s) => {
      acc.count += 1;
      acc.subTotal += s.subTotal || 0;
      acc.gstAmount += s.gstAmount || 0;
      acc.designingCharges += s.designingCharges || 0;
      acc.cuttingCharges += s.cuttingCharges || 0;
      acc.total += s.total || 0;
      acc.paid += s.paid || 0;
      acc.balance += s.balance || 0;
      acc.cash += s.cash || 0;
      acc.upi += s.upi || 0;
      acc.neft += s.neft || 0;
      acc.credit += s.credit || 0;
      return acc;
    },
    { count: 0, subTotal: 0, gstAmount: 0, designingCharges: 0, cuttingCharges: 0, total: 0, paid: 0, balance: 0, cash: 0, upi: 0, neft: 0, credit: 0 }
  );

  const payByMode = { cash: 0, upi: 0, neft: 0, total: 0, count: 0 };
  for (const p of paymentsAgg) {
    payByMode.total += p.total;
    payByMode.count += p.count;
    if (p._id === "cash" || p._id === "upi" || p._id === "neft") payByMode[p._id] += p.total;
  }

  const purchaseTotal = purchaseRows.reduce((s, r) => s + (r.amount || 0), 0);
  const purchaseGst = purchaseRows.reduce((s, r) => s + (r.gstAmount || 0), 0);

  const expByHeadMap = new Map<string, { head: string; total: number; count: number }>();
  let dailyExpTotal = 0;
  for (const e of dailyExpRows) {
    dailyExpTotal += e.amount || 0;
    const head = e.head || "Other";
    const cur = expByHeadMap.get(head) ?? { head, total: 0, count: 0 };
    cur.total += e.amount || 0;
    cur.count += 1;
    expByHeadMap.set(head, cur);
  }

  const claimsTotal = expenseClaimsAgg[0]?.total ?? 0;
  const paidInvTotal = paidInvoicesAgg[0]?.total ?? 0;
  const totalCollections = salesSummary.paid + payByMode.total + paidInvTotal;
  const totalOutflow = purchaseTotal + dailyExpTotal + claimsTotal;

  return {
    period: { from: ymdUTC(from), to: ymdUTC(to) },
    sales: {
      ...salesSummary,
      rows: salesRows.map((s) => ({
        saleNumber: s.saleNumber,
        date: ymdUTC(new Date(s.date)),
        customerName: s.customerName,
        product: s.product,
        qty: s.qty,
        total: s.total,
        paid: s.paid,
        balance: s.balance,
      })),
    },
    payments: payByMode,
    purchases: {
      count: purchaseRows.length,
      total: purchaseTotal,
      gstAmount: purchaseGst,
      rows: purchaseRows.map((p) => ({
        purchaseNumber: p.purchaseNumber,
        date: ymdUTC(new Date(p.date)),
        supplierName: p.supplierName || "—",
        particulars: p.particulars,
        mode: p.mode.toUpperCase(),
        amount: p.amount,
      })),
    },
    dailyExpenses: {
      count: dailyExpRows.length,
      total: dailyExpTotal,
      byHead: Array.from(expByHeadMap.values()).sort((a, b) => b.total - a.total),
      rows: dailyExpRows.map((e) => ({
        expenseNumber: e.expenseNumber,
        date: ymdUTC(new Date(e.date)),
        head: e.head || "Other",
        particulars: e.particulars,
        mode: e.mode.toUpperCase(),
        amount: e.amount,
      })),
    },
    expenseClaims: { count: expenseClaimsAgg[0]?.count ?? 0, total: claimsTotal },
    invoices: {
      paidCount: paidInvoicesAgg[0]?.count ?? 0,
      paidTotal: paidInvTotal,
      pendingCount: pendingInvoicesAgg[0]?.count ?? 0,
      pendingTotal: pendingInvoicesAgg[0]?.total ?? 0,
    },
    orders: {
      createdCount: ordersCreatedAgg[0]?.count ?? 0,
      createdTotal: ordersCreatedAgg[0]?.total ?? 0,
      activeCount: activeOrdersCount,
    },
    workforce: { activeEmployees, presentRecords, approvedLeaves },
    stock: {
      totalActive: totalActiveStock,
      lowStockCount: lowStockItems.length,
      lowStockItems: lowStockItems.map((i) => ({
        code: i.sku,
        name: i.name,
        currentQty: i.currentQty,
        reorderLevel: i.reorderLevel,
        unit: i.unit,
      })),
    },
    summary: {
      totalCollections,
      totalOutflow,
      netCashflow: totalCollections - totalOutflow,
    },
  };
}
