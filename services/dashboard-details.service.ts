import { connectDB } from "@/lib/mongodb/connect";
import { NOT_NON_GST } from "@/lib/auth/non-gst";
import { businessDate } from "@/lib/utils/dates";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { Attendance } from "@/models/Attendance";
import { Client } from "@/models/Client";
import { DailyExpense } from "@/models/DailyExpense";
import { Employee } from "@/models/Employee";
import { Expense } from "@/models/Expense";
import { Invoice } from "@/models/Invoice";
import { Leave } from "@/models/Leave";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";
import { Purchase } from "@/models/Purchase";
import { Sale } from "@/models/Sale";
import { StockItem } from "@/models/StockItem";
import type {
  AdminCardDetailsResponse,
  AdminCardKey,
  DetailTable,
} from "@/lib/types/dashboard-details";

const PRESENT_STATUSES = ["present", "late", "remote", "half-day"];

function getMonthRange() {
  const today = businessDate();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
  const monthLabel = monthStart.toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { today, monthStart, nextMonthStart, monthLabel };
}

type PopulatedName = { company?: string; name?: string; employeeCode?: string; department?: string } | null | undefined;

function displayClient(client: PopulatedName): string {
  return client?.company || client?.name || "—";
}

function buildSalesTable(
  title: string,
  emptyText: string,
  sales: Array<{
    _id: unknown;
    saleNumber: string;
    date: Date;
    customerName: string;
    product: string;
    qty: number;
    total: number;
    paid: number;
    balance: number;
    staffName?: string;
  }>
): DetailTable {
  return {
    title,
    emptyText,
    columns: ["SL #", "Date", "Customer", "Product", "Qty", "Total", "Paid", "Balance", "Staff"],
    rows: sales.map((s) => ({
      id: String(s._id),
      cells: [
        { text: s.saleNumber, tone: "bold" },
        { text: formatDate(s.date) },
        { text: s.customerName },
        { text: s.product },
        { text: String(s.qty) },
        { text: formatCurrency(s.total), tone: "bold" },
        { text: formatCurrency(s.paid), tone: "emerald" },
        { text: formatCurrency(s.balance), tone: s.balance > 0 ? "amber" : "emerald" },
        { text: s.staffName || "—", tone: "muted" },
      ],
    })),
  };
}

function buildPurchasesTable(
  purchases: Array<{
    _id: unknown;
    purchaseNumber: string;
    date: Date;
    supplierName: string;
    particulars: string;
    mode: string;
    amount: number;
    paidByName?: string;
  }>
): DetailTable {
  return {
    title: `Purchases (${purchases.length})`,
    emptyText: "No purchases recorded this month.",
    columns: ["Purchase #", "Date", "Supplier", "Particulars", "Mode", "Amount", "Paid By"],
    rows: purchases.map((p) => ({
      id: String(p._id),
      cells: [
        { text: p.purchaseNumber, tone: "bold" },
        { text: formatDate(p.date) },
        { text: p.supplierName || "—" },
        { text: p.particulars },
        { text: p.mode.toUpperCase(), tone: "muted" },
        { text: formatCurrency(p.amount), tone: "rose" },
        { text: p.paidByName || "—", tone: "muted" },
      ],
    })),
  };
}

function buildDailyExpensesTable(
  expenses: Array<{
    _id: unknown;
    expenseNumber: string;
    date: Date;
    head: string;
    particulars: string;
    mode: string;
    amount: number;
    paidByName?: string;
  }>
): DetailTable {
  return {
    title: `Daily Expenses (${expenses.length})`,
    emptyText: "No daily expenses recorded this month.",
    columns: ["Expense #", "Date", "Head", "Particulars", "Mode", "Amount", "Paid By"],
    rows: expenses.map((e) => ({
      id: String(e._id),
      cells: [
        { text: e.expenseNumber, tone: "bold" },
        { text: formatDate(e.date) },
        { text: e.head },
        { text: e.particulars },
        { text: e.mode.toUpperCase(), tone: "muted" },
        { text: formatCurrency(e.amount), tone: "rose" },
        { text: e.paidByName || "—", tone: "muted" },
      ],
    })),
  };
}

function buildClaimsTable(
  title: string,
  emptyText: string,
  claims: Array<{
    _id: unknown;
    title: string;
    category: string;
    date: Date;
    amount: number;
    status: string;
    submittedBy?: unknown;
  }>
): DetailTable {
  return {
    title,
    emptyText,
    columns: ["Title", "Employee", "Category", "Date", "Status", "Amount"],
    rows: claims.map((c) => {
      const emp = c.submittedBy as PopulatedName;
      return {
        id: String(c._id),
        cells: [
          { text: c.title, tone: "bold" },
          { text: emp?.name || "—" },
          { text: c.category },
          { text: formatDate(c.date) },
          { text: c.status, tone: c.status === "pending" ? "amber" : "emerald" },
          { text: formatCurrency(c.amount), tone: "rose" },
        ],
      };
    }),
  };
}

export async function getAdminCardDetails(card: AdminCardKey): Promise<AdminCardDetailsResponse> {
  await connectDB();
  const { today, monthStart, nextMonthStart, monthLabel } = getMonthRange();

  switch (card) {
    case "sales-month": {
      const sales = await Sale.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
        .select("saleNumber date customerName product qty total gstAmount cash upi neft credit paid balance staffName")
        .sort({ date: -1, createdAt: -1 })
        .lean();

      const totals = sales.reduce(
        (acc, s) => {
          acc.total += s.total || 0;
          acc.gst += s.gstAmount || 0;
          acc.paid += s.paid || 0;
          acc.balance += s.balance || 0;
          acc.cash += s.cash || 0;
          acc.upi += s.upi || 0;
          acc.neft += s.neft || 0;
          acc.credit += s.credit || 0;
          return acc;
        },
        { total: 0, gst: 0, paid: 0, balance: 0, cash: 0, upi: 0, neft: 0, credit: 0 }
      );

      return {
        card,
        title: `Total Sales (${monthLabel})`,
        description: `Complete breakdown of all ${sales.length} daily sales recorded in ${monthLabel}.`,
        summary: [
          { label: "Total Billed", value: formatCurrency(totals.total), sub: `${sales.length} sales` },
          { label: "Collected (Paid)", value: formatCurrency(totals.paid), tone: "emerald" },
          { label: "Unpaid Balance", value: formatCurrency(totals.balance), tone: totals.balance > 0 ? "amber" : "emerald" },
          { label: "Incl. GST", value: formatCurrency(totals.gst) },
          { label: "Cash", value: formatCurrency(totals.cash) },
          { label: "UPI", value: formatCurrency(totals.upi) },
          { label: "NEFT", value: formatCurrency(totals.neft) },
          { label: "Customer Credit", value: formatCurrency(totals.credit) },
        ],
        links: [{ label: "Open Daily Sales", href: "/sales" }],
        tables: [buildSalesTable(`All Sales in ${monthLabel} (${sales.length})`, "No sales recorded this month.", sales)],
      };
    }

    case "expenses-month": {
      const [purchases, dailyExpenses, claims] = await Promise.all([
        Purchase.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("purchaseNumber date supplierName particulars mode amount paidByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        DailyExpense.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("expenseNumber date head particulars mode amount paidByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Expense.find({
          status: { $in: ["approved", "reimbursed"] },
          date: { $gte: monthStart, $lt: nextMonthStart },
        })
          .populate("submittedBy", "name employeeCode")
          .select("title category date amount status submittedBy")
          .sort({ date: -1 })
          .lean(),
      ]);

      const purTotal = purchases.reduce((s, x) => s + (x.amount || 0), 0);
      const deTotal = dailyExpenses.reduce((s, x) => s + (x.amount || 0), 0);
      const claimTotal = claims.reduce((s, x) => s + (x.amount || 0), 0);
      const combined = purTotal + deTotal + claimTotal;

      return {
        card,
        title: `Expenses for Sales (${monthLabel})`,
        description: "All material purchases, daily operating expenses, and approved/reimbursed staff claims this month.",
        formula: `${formatCurrency(purTotal)} (Purchases) + ${formatCurrency(deTotal)} (Daily Expenses) + ${formatCurrency(claimTotal)} (Claims) = ${formatCurrency(combined)}`,
        summary: [
          { label: "Total Expenses", value: formatCurrency(combined), tone: "rose" },
          { label: "Purchases", value: formatCurrency(purTotal), sub: `${purchases.length} entries`, tone: "rose" },
          { label: "Daily Expenses", value: formatCurrency(deTotal), sub: `${dailyExpenses.length} entries`, tone: "rose" },
          { label: "Approved Claims", value: formatCurrency(claimTotal), sub: `${claims.length} claims`, tone: "rose" },
        ],
        links: [
          { label: "Open Purchases", href: "/purchases" },
          { label: "Open Daily Expenses", href: "/daily-expenses" },
          { label: "Open Expense Claims", href: "/expenses" },
        ],
        tables: [
          buildPurchasesTable(purchases),
          buildDailyExpensesTable(dailyExpenses),
          buildClaimsTable(`Approved / Reimbursed Claims (${claims.length})`, "No approved claims this month.", claims),
        ],
      };
    }

    case "gross-revenue": {
      const [sales, purchases] = await Promise.all([
        Sale.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("saleNumber date customerName product qty total paid balance staffName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Purchase.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("purchaseNumber date supplierName particulars mode amount paidByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
      ]);

      const totalSales = sales.reduce((s, x) => s + (x.total || 0), 0);
      const totalPurchases = purchases.reduce((s, x) => s + (x.amount || 0), 0);
      const grossRevenue = totalSales - totalPurchases;

      return {
        card,
        title: `Gross Revenue (${monthLabel})`,
        description: "Total sales billed this month minus material purchases.",
        formula: `${formatCurrency(totalSales)} (Total Sales) − ${formatCurrency(totalPurchases)} (Purchases) = ${formatCurrency(grossRevenue)}`,
        summary: [
          { label: "Total Sales", value: formatCurrency(totalSales), sub: `${sales.length} sales` },
          { label: "Purchases", value: formatCurrency(totalPurchases), sub: `${purchases.length} purchases`, tone: "rose" },
          { label: "Gross Revenue", value: formatCurrency(grossRevenue), tone: grossRevenue >= 0 ? "emerald" : "amber" },
        ],
        links: [
          { label: "Open Daily Sales", href: "/sales" },
          { label: "Open Purchases", href: "/purchases" },
        ],
        tables: [
          buildSalesTable(`Sales Included (${sales.length})`, "No sales recorded this month.", sales),
          buildPurchasesTable(purchases),
        ],
      };
    }

    case "net-revenue": {
      const [sales, purchases, dailyExpenses, claims] = await Promise.all([
        Sale.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("saleNumber date customerName product qty total paid balance staffName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Purchase.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("purchaseNumber date supplierName particulars mode amount paidByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        DailyExpense.find({ date: { $gte: monthStart, $lt: nextMonthStart } })
          .select("expenseNumber date head particulars mode amount paidByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Expense.find({
          status: { $in: ["approved", "reimbursed"] },
          date: { $gte: monthStart, $lt: nextMonthStart },
        })
          .populate("submittedBy", "name employeeCode")
          .select("title category date amount status submittedBy")
          .sort({ date: -1 })
          .lean(),
      ]);

      const totalSales = sales.reduce((s, x) => s + (x.total || 0), 0);
      const purTotal = purchases.reduce((s, x) => s + (x.amount || 0), 0);
      const deTotal = dailyExpenses.reduce((s, x) => s + (x.amount || 0), 0);
      const claimTotal = claims.reduce((s, x) => s + (x.amount || 0), 0);
      const grossRevenue = totalSales - purTotal;
      const operatingExpenses = deTotal + claimTotal;
      const netRevenue = grossRevenue - operatingExpenses;

      return {
        card,
        title: `Net Revenue (${monthLabel})`,
        description: "Gross revenue minus daily operating expenses and approved/reimbursed staff claims.",
        formula: `${formatCurrency(grossRevenue)} (Gross) − ${formatCurrency(deTotal)} (Daily Expenses) − ${formatCurrency(claimTotal)} (Claims) = ${formatCurrency(netRevenue)}`,
        summary: [
          { label: "Gross Revenue", value: formatCurrency(grossRevenue), tone: grossRevenue >= 0 ? "emerald" : "amber" },
          { label: "Daily Expenses", value: formatCurrency(deTotal), sub: `${dailyExpenses.length} entries`, tone: "rose" },
          { label: "Approved Claims", value: formatCurrency(claimTotal), sub: `${claims.length} claims`, tone: "rose" },
          { label: "Net Revenue", value: formatCurrency(netRevenue), tone: netRevenue >= 0 ? "emerald" : "amber" },
        ],
        links: [
          { label: "Open Daily Sales", href: "/sales" },
          { label: "Open Purchases", href: "/purchases" },
          { label: "Open Daily Expenses", href: "/daily-expenses" },
        ],
        tables: [
          buildDailyExpensesTable(dailyExpenses),
          buildClaimsTable(`Approved / Reimbursed Claims (${claims.length})`, "No approved claims this month.", claims),
          buildPurchasesTable(purchases),
          buildSalesTable(`Sales (${sales.length})`, "No sales recorded this month.", sales),
        ],
      };
    }

    case "employees": {
      const employees = await Employee.find()
        .select("employeeCode name department designation role status joiningDate")
        .sort({ status: 1, name: 1 })
        .lean();

      const activeCount = employees.filter((e) => e.status === "active").length;
      const onLeaveCount = employees.filter((e) => e.status === "on-leave").length;

      return {
        card,
        title: "Total Employees",
        description: `Directory of all ${employees.length} employees across departments.`,
        summary: [
          { label: "Total", value: String(employees.length) },
          { label: "Active", value: String(activeCount), tone: "emerald" },
          { label: "On Leave", value: String(onLeaveCount), tone: "amber" },
          { label: "Inactive", value: String(employees.length - activeCount - onLeaveCount) },
        ],
        links: [{ label: "Manage Employees", href: "/employees" }],
        tables: [
          {
            title: `Employee Roster (${employees.length})`,
            emptyText: "No employees found.",
            columns: ["Code", "Name", "Department", "Designation", "Role", "Status", "Joined"],
            rows: employees.map((e) => ({
              id: String(e._id),
              cells: [
                { text: e.employeeCode, tone: "bold" },
                { text: e.name },
                { text: e.department },
                { text: e.designation },
                { text: e.role, tone: "muted" },
                { text: e.status, tone: e.status === "active" ? "emerald" : "amber" },
                { text: formatDate(e.joiningDate), tone: "muted" },
              ],
            })),
          },
        ],
      };
    }

    case "present-today": {
      const [records, pendingLeaves] = await Promise.all([
        Attendance.find({ date: today })
          .populate("employee", "name employeeCode department")
          .sort({ checkIn: 1 })
          .lean(),
        Leave.countDocuments({ status: "pending" }),
      ]);

      const presentRecords = records.filter((r) => PRESENT_STATUSES.includes(r.status));

      return {
        card,
        title: "Present Today",
        description: `Attendance logs recorded for today (${formatDate(today)}).`,
        summary: [
          { label: "Present Today", value: String(presentRecords.length), tone: "emerald" },
          { label: "Total Logs", value: String(records.length) },
          { label: "Pending Leaves", value: String(pendingLeaves), tone: pendingLeaves > 0 ? "amber" : "default" },
        ],
        links: [{ label: "Open Attendance", href: "/attendance" }],
        tables: [
          {
            title: `Today's Attendance (${records.length})`,
            emptyText: "No attendance records logged today.",
            columns: ["Code", "Employee", "Department", "Status", "Check In", "Check Out", "Hours"],
            rows: records.map((r) => {
              const emp = r.employee as PopulatedName;
              return {
                id: String(r._id),
                cells: [
                  { text: emp?.employeeCode || "—", tone: "bold" },
                  { text: emp?.name || "—" },
                  { text: emp?.department || "—" },
                  {
                    text: r.status,
                    tone: PRESENT_STATUSES.includes(r.status) ? "emerald" : "rose",
                  },
                  { text: formatDateTime(r.checkIn) },
                  { text: formatDateTime(r.checkOut) },
                  { text: r.totalHours ? `${r.totalHours.toFixed(2)}h` : "—" },
                ],
              };
            }),
          },
        ],
      };
    }

    case "active-orders": {
      const [orders, activeClients] = await Promise.all([
        Order.find({ status: { $in: ["pending", "in-production", "quality-check"] } })
          .populate("client", "company name")
          .select("orderNumber client title printType totalAmount dueDate status")
          .sort({ dueDate: 1 })
          .lean(),
        Client.countDocuments({ status: "active" }),
      ]);

      const totalValue = orders.reduce((s, o) => s + (o.totalAmount || 0), 0);

      return {
        card,
        title: "Active Print Orders",
        description: "Orders currently pending, in production, or in quality check.",
        summary: [
          { label: "Active Orders", value: String(orders.length) },
          { label: "Order Value", value: formatCurrency(totalValue), tone: "emerald" },
          { label: "Active Clients", value: String(activeClients) },
        ],
        links: [
          { label: "Open Print Orders", href: "/orders" },
          { label: "Open Clients", href: "/clients" },
        ],
        tables: [
          {
            title: `Active Orders (${orders.length})`,
            emptyText: "No active print orders.",
            columns: ["Order #", "Client", "Title", "Type", "Due Date", "Amount", "Status"],
            rows: orders.map((o) => ({
              id: String(o._id),
              cells: [
                { text: o.orderNumber, tone: "bold" },
                { text: displayClient(o.client as PopulatedName) },
                { text: o.title },
                { text: o.printType, tone: "muted" },
                { text: formatDate(o.dueDate) },
                { text: formatCurrency(o.totalAmount), tone: "bold" },
                { text: o.status, tone: "amber" },
              ],
            })),
          },
        ],
      };
    }

    case "collected-revenue": {
      const [paidInvoices, payments, paidSales, unpaidSales, overdueCount] = await Promise.all([
        Invoice.find({ status: "paid", ...NOT_NON_GST })
          .populate("client", "company name")
          .select("invoiceNumber client totalAmount issueDate paidDate status")
          .sort({ paidDate: -1, issueDate: -1 })
          .lean(),
        Payment.find()
          .select("paymentNumber date category customerName particulars mode amount receivedByName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Sale.find({ paid: { $gt: 0 } })
          .select("saleNumber date customerName product qty total paid balance staffName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Sale.find({ balance: { $gt: 0 } })
          .select("saleNumber date customerName product qty total paid balance staffName")
          .sort({ date: -1, createdAt: -1 })
          .lean(),
        Invoice.countDocuments({ status: "overdue", ...NOT_NON_GST }),
      ]);

      const invTotal = paidInvoices.reduce((s, x) => s + (x.totalAmount || 0), 0);
      const payTotal = payments.reduce((s, x) => s + (x.amount || 0), 0);
      const salePaidTotal = paidSales.reduce((s, x) => s + (x.paid || 0), 0);
      const collectedTotal = invTotal + payTotal + salePaidTotal;
      const unpaidTotal = unpaidSales.reduce((s, x) => s + (x.balance || 0), 0);

      return {
        card,
        title: "Total Collected Revenue",
        description: "All-time money actually collected across paid GST invoices, daily sales payments, and client payment receipts.",
        formula: `${formatCurrency(invTotal)} (Paid Invoices) + ${formatCurrency(salePaidTotal)} (Paid Sales) + ${formatCurrency(payTotal)} (Payments) = ${formatCurrency(collectedTotal)}`,
        summary: [
          { label: "Total Collected", value: formatCurrency(collectedTotal), tone: "emerald" },
          { label: "Paid Invoices", value: formatCurrency(invTotal), sub: `${paidInvoices.length} invoices` },
          { label: "Paid on Sales", value: formatCurrency(salePaidTotal), sub: `${paidSales.length} sales` },
          { label: "Payment Receipts", value: formatCurrency(payTotal), sub: `${payments.length} receipts` },
          { label: "Unpaid Sales Due", value: formatCurrency(unpaidTotal), sub: `${unpaidSales.length} unpaid sales`, tone: "amber" },
          { label: "Overdue Invoices", value: String(overdueCount), tone: overdueCount > 0 ? "rose" : "default" },
        ],
        links: [
          { label: "Open Payments", href: "/payments" },
          { label: "Open Invoices", href: "/invoices" },
          { label: "Open Daily Sales", href: "/sales" },
        ],
        tables: [
          {
            title: `Paid GST Invoices (${paidInvoices.length})`,
            emptyText: "No paid GST invoices.",
            columns: ["Invoice #", "Client", "Issue Date", "Paid Date", "Amount"],
            rows: paidInvoices.map((inv) => ({
              id: String(inv._id),
              cells: [
                { text: inv.invoiceNumber, tone: "bold" },
                { text: displayClient(inv.client as PopulatedName) },
                { text: formatDate(inv.issueDate) },
                { text: formatDate(inv.paidDate) },
                { text: formatCurrency(inv.totalAmount), tone: "emerald" },
              ],
            })),
          },
          {
            title: `Payment Receipts (${payments.length})`,
            emptyText: "No payment receipts recorded.",
            columns: ["Payment #", "Date", "Customer", "Particulars", "Mode", "Amount", "Received By"],
            rows: payments.map((p) => ({
              id: String(p._id),
              cells: [
                { text: p.paymentNumber, tone: "bold" },
                { text: formatDate(p.date) },
                { text: p.customerName || "—" },
                { text: p.particulars },
                { text: p.mode.toUpperCase(), tone: "muted" },
                { text: formatCurrency(p.amount), tone: "emerald" },
                { text: p.receivedByName || "—", tone: "muted" },
              ],
            })),
          },
          buildSalesTable(`Sales with Collected Payments (${paidSales.length})`, "No paid sales recorded.", paidSales),
          buildSalesTable(`Unpaid Sales Balance Due (${unpaidSales.length})`, "No unpaid sales.", unpaidSales),
        ],
      };
    }

    case "today-sales": {
      const sales = await Sale.find({ date: today })
        .select("saleNumber date customerName product qty total paid balance staffName")
        .sort({ createdAt: -1 })
        .lean();

      const total = sales.reduce((s, x) => s + (x.total || 0), 0);
      const paid = sales.reduce((s, x) => s + (x.paid || 0), 0);
      const balance = sales.reduce((s, x) => s + (x.balance || 0), 0);

      return {
        card,
        title: `Today's Sales (${formatDate(today)})`,
        description: `All ${sales.length} daily sales entries recorded today.`,
        summary: [
          { label: "Total Billed", value: formatCurrency(total), sub: `${sales.length} entries` },
          { label: "Collected", value: formatCurrency(paid), tone: "emerald" },
          { label: "Balance Due", value: formatCurrency(balance), tone: balance > 0 ? "amber" : "emerald" },
        ],
        links: [{ label: "Open Daily Sales", href: "/sales" }],
        tables: [buildSalesTable(`Today's Sales (${sales.length})`, "No sales recorded today.", sales)],
      };
    }

    case "pending-leaves": {
      const leaves = await Leave.find({ status: "pending" })
        .populate("employee", "name employeeCode department")
        .select("employee leaveType startDate endDate days reason status")
        .sort({ createdAt: -1 })
        .lean();

      return {
        card,
        title: "Pending Leave Approvals",
        description: "Leave requests awaiting manager or admin review.",
        summary: [{ label: "Pending Requests", value: String(leaves.length), tone: leaves.length > 0 ? "amber" : "default" }],
        links: [{ label: "Review Leaves", href: "/leave-management" }],
        tables: [
          {
            title: `Pending Leave Requests (${leaves.length})`,
            emptyText: "No pending leave requests.",
            columns: ["Employee", "Department", "Type", "From", "To", "Days", "Reason"],
            rows: leaves.map((l) => {
              const emp = l.employee as PopulatedName;
              return {
                id: String(l._id),
                cells: [
                  { text: emp?.name ? `${emp.name} (${emp.employeeCode || ""})` : "—", tone: "bold" },
                  { text: emp?.department || "—" },
                  { text: l.leaveType },
                  { text: formatDate(l.startDate) },
                  { text: formatDate(l.endDate) },
                  { text: String(l.days) },
                  { text: l.reason, tone: "muted" },
                ],
              };
            }),
          },
        ],
      };
    }

    case "pending-expenses": {
      const claims = await Expense.find({ status: "pending" })
        .populate("submittedBy", "name employeeCode")
        .select("title category date amount status submittedBy")
        .sort({ createdAt: -1 })
        .lean();

      const total = claims.reduce((s, c) => s + (c.amount || 0), 0);

      return {
        card,
        title: "Pending Expense Claims",
        description: "Staff expense claims waiting for approval.",
        summary: [
          { label: "Pending Claims", value: String(claims.length), tone: claims.length > 0 ? "rose" : "default" },
          { label: "Total Claimed", value: formatCurrency(total), tone: "rose" },
        ],
        links: [{ label: "Review Expense Claims", href: "/expenses" }],
        tables: [buildClaimsTable(`Pending Claims (${claims.length})`, "No pending expense claims.", claims)],
      };
    }

    case "low-stock": {
      const items = await StockItem.find({
        isActive: true,
        $expr: { $lte: ["$currentQty", "$reorderLevel"] },
      })
        .select("sku name category unit currentQty reorderLevel location")
        .sort({ currentQty: 1 })
        .lean();

      const outOfStock = items.filter((i) => i.currentQty <= 0).length;

      return {
        card,
        title: "Low Stock Alerts",
        description: "Active inventory items at or below their reorder threshold.",
        summary: [
          { label: "Alert Items", value: String(items.length), tone: items.length > 0 ? "amber" : "emerald" },
          { label: "Out of Stock", value: String(outOfStock), tone: outOfStock > 0 ? "rose" : "default" },
        ],
        links: [{ label: "Open Stock Inventory", href: "/stock" }],
        tables: [
          {
            title: `Low / Out-of-Stock Items (${items.length})`,
            emptyText: "All materials are above their reorder levels.",
            columns: ["SKU", "Item Name", "Category", "Current Qty", "Reorder Level", "Location", "Status"],
            rows: items.map((i) => ({
              id: String(i._id),
              cells: [
                { text: i.sku, tone: "bold" },
                { text: i.name },
                { text: i.category, tone: "muted" },
                { text: `${i.currentQty} ${i.unit}`, tone: i.currentQty <= 0 ? "rose" : "amber" },
                { text: `${i.reorderLevel} ${i.unit}` },
                { text: i.location || "—", tone: "muted" },
                { text: i.currentQty <= 0 ? "Out of stock" : "Low", tone: i.currentQty <= 0 ? "rose" : "amber" },
              ],
            })),
          },
        ],
      };
    }
  }
}
