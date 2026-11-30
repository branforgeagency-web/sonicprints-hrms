import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { Leave } from "@/models/Leave";
import { Payroll } from "@/models/Payroll";
import { Client } from "@/models/Client";
import { Order } from "@/models/Order";
import { Sale } from "@/models/Sale";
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

  const [
    totalEmployees,
    activeEmployees,
    presentToday,
    pendingLeaves,
    totalClients,
    activeOrders,
    todaySalesAgg,
    pendingExpenses,
    paidInvoices,
    overdueInvoices,
    lowStockCount,
    recentOrders,
    recentInvoices,
    departmentAgg,
    monthlyRevenueAgg,
    monthlyExpenseAgg,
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
    Expense.countDocuments({ status: "pending" }),
    // Without-GST bills are password-protected, so they are left out of dashboard figures.
    Invoice.aggregate([
      { $match: { status: "paid", ...NOT_NON_GST } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),
    Invoice.countDocuments({ status: "overdue", ...NOT_NON_GST }),
    StockItem.countDocuments({ isActive: true, $expr: { $lte: ["$currentQty", "$reorderLevel"] } }),
    Order.find().populate("client", "company name").sort({ createdAt: -1 }).limit(5).lean(),
    Invoice.find(NOT_NON_GST).populate("client", "company name").sort({ createdAt: -1 }).limit(5).lean(),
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
      // Latest 6 months (sorted newest first, then re-ordered below).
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
  ]);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const cashflowMap = new Map<string, { month: string; revenue: number; expenses: number }>();

  for (const r of monthlyRevenueAgg) {
    const key = `${r._id.year}-${r._id.month}`;
    cashflowMap.set(key, {
      month: `${monthNames[r._id.month - 1]} ${r._id.year}`,
      revenue: r.revenue,
      expenses: 0,
    });
  }
  for (const e of monthlyExpenseAgg) {
    const key = `${e._id.year}-${e._id.month}`;
    const existing = cashflowMap.get(key) ?? {
      month: `${monthNames[e._id.month - 1]} ${e._id.year}`,
      revenue: 0,
      expenses: 0,
    };
    existing.expenses = e.expenses;
    cashflowMap.set(key, existing);
  }

  return {
    metrics: {
      totalEmployees,
      activeEmployees,
      presentToday,
      pendingLeaves,
      totalClients,
      activeOrders,
      todaySales: { total: todaySalesAgg[0]?.total ?? 0, count: todaySalesAgg[0]?.count ?? 0 },
      pendingExpenses,
      totalRevenue: paidInvoices[0]?.total ?? 0,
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
