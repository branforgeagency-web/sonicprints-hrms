import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { Leave } from "@/models/Leave";
import { Payroll } from "@/models/Payroll";
import { Client } from "@/models/Client";
import { Order } from "@/models/Order";
import { Sale } from "@/models/Sale";
import { Payment } from "@/models/Payment";
import { Purchase } from "@/models/Purchase";
import { DailyExpense } from "@/models/DailyExpense";
import { Expense } from "@/models/Expense";
import { Invoice } from "@/models/Invoice";
import { StockItem } from "@/models/StockItem";
import { APP_TIMEZONE, businessDate } from "@/lib/utils/dates";
import { markOverdueInvoices } from "@/services/invoice.service";
import { NOT_NON_GST } from "@/lib/auth/non-gst";
import { findCurrentAttendance } from "@/services/attendance.service";

const PRESENT_STATUSES: Array<"present" | "late" | "remote" | "half-day"> = ["present", "late", "remote", "half-day"];

function todayStartUTC(): Date {
  return businessDate();
}

export async function getAdminDashboardData() {
  await connectDB();
  await markOverdueInvoices();
  const today = todayStartUTC();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
  const monthLabel = monthStart.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  const [
    totalEmployees,
    activeEmployees,
    presentToday,
    pendingLeaves,
    totalClients,
    activeOrders,
    todaySalesAgg,
    monthlySalesAgg,
    monthlyPaymentsAgg,
    monthlyPurchasesAgg,
    monthlyDailyExpensesAgg,
    monthlyExpenseClaimsAgg,
    monthlyPaidInvoicesAgg,
    totalSalesDueAgg,
    pendingExpenses,
    paidInvoices,
    allSalesPaidAgg,
    allPaymentsAgg,
    overdueInvoices,
    lowStockCount,
    recentOrders,
    recentInvoices,
    recentSales,
    departmentAgg,
    monthlyInvoiceRevAgg,
    monthlySaleRevAgg,
    monthlyPaymentRevAgg,
    monthlyClaimExpAgg,
    monthlyDailyExpAgg,
    monthlyPurchaseExpAgg,
  ] = await Promise.all([
    Employee.countDocuments(),
    Employee.countDocuments({ status: "active" }),
    Attendance.countDocuments({ date: today, status: { $in: PRESENT_STATUSES } }),
    Leave.countDocuments({ status: "pending" }),
    Client.countDocuments({ status: "active" }),
    Order.countDocuments({ status: { $in: ["pending", "in-production", "quality-check"] } }),
    Sale.aggregate<{ total: number; count: number }>([
      { $match: { date: today } },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } },
    ]),
    Sale.aggregate<{
      total: number;
      paid: number;
      balance: number;
      cash: number;
      upi: number;
      neft: number;
      credit: number;
      gst: number;
      count: number;
    }>([
      { $match: { date: { $gte: monthStart, $lt: nextMonthStart } } },
      {
        $group: {
          _id: null,
          total: { $sum: "$total" },
          paid: { $sum: "$paid" },
          balance: { $sum: "$balance" },
          cash: { $sum: "$cash" },
          upi: { $sum: "$upi" },
          neft: { $sum: "$neft" },
          credit: { $sum: "$credit" },
          gst: { $sum: "$gstAmount" },
          count: { $sum: 1 },
        },
      },
    ]),
    Payment.aggregate<{ total: number; count: number }>([
      { $match: { date: { $gte: monthStart, $lt: nextMonthStart } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    Purchase.aggregate<{ total: number; count: number }>([
      { $match: { date: { $gte: monthStart, $lt: nextMonthStart } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    DailyExpense.aggregate<{ total: number; count: number }>([
      { $match: { date: { $gte: monthStart, $lt: nextMonthStart } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    Expense.aggregate<{ total: number; count: number }>([
      {
        $match: {
          status: { $in: ["approved", "reimbursed"] },
          date: { $gte: monthStart, $lt: nextMonthStart },
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate<{ total: number; count: number }>([
      {
        $match: {
          status: "paid",
          ...NOT_NON_GST,
          $or: [
            { paidDate: { $gte: monthStart, $lt: nextMonthStart } },
            { paidDate: null, issueDate: { $gte: monthStart, $lt: nextMonthStart } },
          ],
        },
      },
      { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
    ]),
    Sale.aggregate<{ total: number; count: number }>([
      { $match: { balance: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: "$balance" }, count: { $sum: 1 } } },
    ]),
    Expense.countDocuments({ status: "pending" }),
    // Without-GST bills are password-protected, so they are left out of dashboard figures.
    Invoice.aggregate([
      { $match: { status: "paid", ...NOT_NON_GST } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),
    Sale.aggregate([{ $group: { _id: null, total: { $sum: "$paid" } } }]),
    Payment.aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }]),
    Invoice.countDocuments({ status: "overdue", ...NOT_NON_GST }),
    StockItem.countDocuments({ isActive: true, $expr: { $lte: ["$currentQty", "$reorderLevel"] } }),
    Order.find().populate("client", "company name").sort({ createdAt: -1 }).limit(5).lean(),
    Invoice.find(NOT_NON_GST).populate("client", "company name").sort({ createdAt: -1 }).limit(5).lean(),
    Sale.find()
      .select("saleNumber date customerName product qty total paid balance staffName")
      .sort({ date: -1, createdAt: -1 })
      .limit(5)
      .lean(),
    Employee.aggregate([
      { $group: { _id: "$department", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Invoice.aggregate([
      { $match: { status: "paid", ...NOT_NON_GST } },
      { $addFields: { revenueDate: { $ifNull: ["$paidDate", "$issueDate"] } } },
      {
        $group: {
          _id: {
            year: { $year: { date: "$revenueDate", timezone: APP_TIMEZONE } },
            month: { $month: { date: "$revenueDate", timezone: APP_TIMEZONE } },
          },
          revenue: { $sum: "$totalAmount" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
    Sale.aggregate([
      {
        $group: {
          _id: {
            year: { $year: { date: "$date", timezone: APP_TIMEZONE } },
            month: { $month: { date: "$date", timezone: APP_TIMEZONE } },
          },
          revenue: { $sum: "$paid" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
    Payment.aggregate([
      {
        $group: {
          _id: {
            year: { $year: { date: "$date", timezone: APP_TIMEZONE } },
            month: { $month: { date: "$date", timezone: APP_TIMEZONE } },
          },
          revenue: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
    Expense.aggregate([
      { $match: { status: { $in: ["approved", "reimbursed"] } } },
      {
        $group: {
          _id: { year: { $year: "$date" }, month: { $month: "$date" } },
          expenses: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
    DailyExpense.aggregate([
      {
        $group: {
          _id: {
            year: { $year: { date: "$date", timezone: APP_TIMEZONE } },
            month: { $month: { date: "$date", timezone: APP_TIMEZONE } },
          },
          expenses: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
    Purchase.aggregate([
      {
        $group: {
          _id: {
            year: { $year: { date: "$date", timezone: APP_TIMEZONE } },
            month: { $month: { date: "$date", timezone: APP_TIMEZONE } },
          },
          expenses: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
  ]);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const cashflowMap = new Map<string, { month: string; revenue: number; expenses: number }>();
  const touchMonth = (y: number, m: number) => {
    const key = `${y}-${m}`;
    let row = cashflowMap.get(key);
    if (!row) {
      row = { month: `${monthNames[m - 1]} ${y}`, revenue: 0, expenses: 0 };
      cashflowMap.set(key, row);
    }
    return row;
  };

  for (const agg of [monthlyInvoiceRevAgg, monthlySaleRevAgg, monthlyPaymentRevAgg]) {
    for (const r of agg) {
      touchMonth(r._id.year, r._id.month).revenue += r.revenue;
    }
  }
  for (const agg of [monthlyClaimExpAgg, monthlyDailyExpAgg, monthlyPurchaseExpAgg]) {
    for (const e of agg) {
      touchMonth(e._id.year, e._id.month).expenses += e.expenses;
    }
  }

  const mSales = monthlySalesAgg[0] ?? {
    total: 0,
    paid: 0,
    balance: 0,
    cash: 0,
    upi: 0,
    neft: 0,
    credit: 0,
    gst: 0,
    count: 0,
  };
  const mPayments = monthlyPaymentsAgg[0] ?? { total: 0, count: 0 };
  const mPurchases = monthlyPurchasesAgg[0] ?? { total: 0, count: 0 };
  const mDailyExp = monthlyDailyExpensesAgg[0] ?? { total: 0, count: 0 };
  const mClaims = monthlyExpenseClaimsAgg[0] ?? { total: 0, count: 0 };
  const mPaidInv = monthlyPaidInvoicesAgg[0] ?? { total: 0, count: 0 };
  const monthlyRevenue = mSales.paid + mPayments.total + mPaidInv.total;
  const monthlyExpenses = mDailyExp.total + mPurchases.total + mClaims.total;

  // This month's sales vs the costs behind them:
  // Gross Revenue = Total Sales - Purchases (materials); Net Revenue = Gross Revenue - Daily Expenses - approved claims.
  const operatingExpenses = mDailyExp.total + mClaims.total;
  const grossRevenue = mSales.total - mPurchases.total;
  const salesSummary = {
    totalSales: mSales.total,
    salesCount: mSales.count,
    gst: mSales.gst,
    purchases: mPurchases.total,
    operatingExpenses,
    expenses: mPurchases.total + operatingExpenses,
    grossRevenue,
    netRevenue: grossRevenue - operatingExpenses,
  };

  return {
    monthLabel,
    metrics: {
      totalEmployees,
      activeEmployees,
      presentToday,
      pendingLeaves,
      totalClients,
      activeOrders,
      todaySales: { total: todaySalesAgg[0]?.total ?? 0, count: todaySalesAgg[0]?.count ?? 0 },
      monthlySales: mSales,
      monthlyPayments: mPayments,
      monthlyPurchases: mPurchases,
      monthlyDailyExpenses: mDailyExp,
      monthlyExpenseClaims: mClaims,
      monthlyPaidInvoices: mPaidInv,
      monthlyRevenue,
      monthlyExpenses,
      monthlyNet: monthlyRevenue - monthlyExpenses,
      salesSummary,
      totalSalesDue: { total: totalSalesDueAgg[0]?.total ?? 0, count: totalSalesDueAgg[0]?.count ?? 0 },
      pendingExpenses,
      totalRevenue:
        (paidInvoices[0]?.total ?? 0) +
        (allSalesPaidAgg[0]?.total ?? 0) +
        (allPaymentsAgg[0]?.total ?? 0),
      overdueInvoices,
      lowStockCount,
    },
    departmentDistribution: departmentAgg.map((d) => ({
      department: d._id || "Unassigned",
      count: d.count,
    })),
    cashflow: Array.from(cashflowMap.entries())
      .sort(([a], [b]) => {
        const [ay, am] = a.split("-").map(Number);
        const [by, bm] = b.split("-").map(Number);
        return ay - by || am - bm;
      })
      .slice(-6)
      .map(([, v]) => v),
    recentOrders: JSON.parse(JSON.stringify(recentOrders)),
    recentInvoices: JSON.parse(JSON.stringify(recentInvoices)),
    recentSales: JSON.parse(JSON.stringify(recentSales)),
  };
}

export async function getHrDashboardData() {
  await connectDB();
  const today = todayStartUTC();
  const currentMonth = today.getUTCMonth() + 1;
  const currentYear = today.getUTCFullYear();

  const [
    totalEmployees,
    activeEmployees,
    onLeaveEmployees,
    presentToday,
    pendingLeavesList,
    payrollSummary,
    departmentAgg,
  ] = await Promise.all([
    Employee.countDocuments(),
    Employee.countDocuments({ status: "active" }),
    Leave.distinct("employee", {
      status: "approved",
      startDate: { $lte: today },
      endDate: { $gte: today },
    }).then((ids) => ids.length),
    Attendance.countDocuments({ date: today, status: { $in: PRESENT_STATUSES } }),
    Leave.find({ status: "pending" })
      .populate("employee", "name employeeCode department")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    Payroll.aggregate([
      { $match: { month: currentMonth, year: currentYear } },
      {
        $group: {
          _id: "$status",
          totalNet: { $sum: "$netSalary" },
          count: { $sum: 1 },
        },
      },
    ]),
    Employee.aggregate([
      { $group: { _id: "$department", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  return {
    metrics: {
      totalEmployees,
      activeEmployees,
      onLeaveEmployees,
      presentToday,
      pendingLeaveCount: await Leave.countDocuments({ status: "pending" }),
    },
    pendingLeaves: JSON.parse(JSON.stringify(pendingLeavesList)),
    payrollSummary,
    departmentDistribution: departmentAgg.map((d) => ({
      department: d._id || "Unassigned",
      count: d.count,
    })),
  };
}

export async function getManagerDashboardData() {
  await connectDB();
  const today = todayStartUTC();

  const [todaySalesAgg, dueAgg, recentSales, activeOrders, pendingLeaves, orderStatusAgg] = await Promise.all([
    Sale.aggregate<{ total: number; count: number }>([
      { $match: { date: today } },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } },
    ]),
    Sale.aggregate<{ total: number; count: number }>([
      { $match: { balance: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: "$balance" }, count: { $sum: 1 } } },
    ]),
    Sale.find()
      .select("saleNumber date customerName product total balance staffName")
      .sort({ date: -1, createdAt: -1 })
      .limit(10)
      .lean(),
    Order.find({ status: { $in: ["pending", "in-production", "quality-check"] } })
      .populate("client", "company name")
      .sort({ dueDate: 1 })
      .limit(10)
      .lean(),
    Leave.countDocuments({ status: "pending" }),
    Order.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  return {
    metrics: {
      todaySales: { total: todaySalesAgg[0]?.total ?? 0, count: todaySalesAgg[0]?.count ?? 0 },
      balanceDue: { total: dueAgg[0]?.total ?? 0, count: dueAgg[0]?.count ?? 0 },
      activeOrdersCount: activeOrders.length,
      pendingLeaves,
    },
    recentSales: JSON.parse(JSON.stringify(recentSales)),
    activeOrders: JSON.parse(JSON.stringify(activeOrders)),
    orderStatusDistribution: orderStatusAgg.map((s) => ({
      status: s._id,
      count: s.count,
    })),
  };
}

export async function getEmployeeDashboardData(employeeId: string) {
  await connectDB();

  const [todayAttendance, recentAttendance, myLeaves, mySales] =
    await Promise.all([
      findCurrentAttendance(employeeId).then((r) => (r ? r.toObject() : null)),
      Attendance.find({ employee: employeeId }).sort({ date: -1 }).limit(10).lean(),
      Leave.find({ employee: employeeId }).sort({ createdAt: -1 }).limit(5).lean(),
      Sale.find({ staff: employeeId })
        .select("saleNumber date customerName product total balance")
        .sort({ date: -1, createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

  return {
    todayAttendance: JSON.parse(JSON.stringify(todayAttendance)),
    recentAttendance: JSON.parse(JSON.stringify(recentAttendance)),
    myLeaves: JSON.parse(JSON.stringify(myLeaves)),
    mySales: JSON.parse(JSON.stringify(mySales)),
  };
}
