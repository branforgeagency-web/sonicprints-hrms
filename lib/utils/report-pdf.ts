import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ExecutiveReportData } from "@/services/executive-report.service";

const rs = (n: number) =>
  `Rs. ${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)}`;

const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

type DocWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

export function downloadExecutiveReportPDF(report: ExecutiveReportData) {
  const doc = new jsPDF() as DocWithAutoTable;
  const periodLabel = `${fmtDate(report.period.from)} to ${fmtDate(report.period.to)}`;

  doc.setFontSize(18);
  doc.setTextColor(13, 31, 20);
  doc.text("SONIC PRINTS", 14, 18);

  doc.setFontSize(11);
  doc.setTextColor(184, 90, 20);
  doc.text(`Executive Business Report — ${periodLabel}`, 14, 25);

  doc.setFontSize(8.5);
  doc.setTextColor(92, 102, 94);
  doc.text(`Generated on ${new Date().toLocaleString("en-IN")}`, 14, 30);

  autoTable(doc, {
    startY: 36,
    headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
    styles: { fontSize: 9 },
    columnStyles: { 2: { halign: "right" } },
    head: [["Metric", "Count / Details", "Amount (INR)"]],
    body: [
      ["Daily Sales (Total Billed)", `${report.sales.count} sales`, rs(report.sales.total)],
      ["  - Collected on Sales", `Cash ${rs(report.sales.cash)} | UPI ${rs(report.sales.upi)} | NEFT ${rs(report.sales.neft)}`, rs(report.sales.paid)],
      ["  - Credit Used on Sales", "Customer credit applied", rs(report.sales.credit)],
      ["  - Pending Sales Balance", "Outstanding from sales in period", rs(report.sales.balance)],
      ["Payments Received", `${report.payments.count} receipts (Cash ${rs(report.payments.cash)} | UPI ${rs(report.payments.upi)} | NEFT ${rs(report.payments.neft)})`, rs(report.payments.total)],
      ["Paid Invoices", `${report.invoices.paidCount} paid (${report.invoices.pendingCount} pending: ${rs(report.invoices.pendingTotal)})`, rs(report.invoices.paidTotal)],
      ["Total Revenue / Collections", "Sales Paid + Payments + Paid Invoices", rs(report.summary.totalCollections)],
      ["Daily Purchases", `${report.purchases.count} entries (GST: ${rs(report.purchases.gstAmount)})`, rs(report.purchases.total)],
      ["Daily Expenses", `${report.dailyExpenses.count} entries`, rs(report.dailyExpenses.total)],
      ["Staff Expense Claims", `${report.expenseClaims.count} approved/reimbursed`, rs(report.expenseClaims.total)],
      ["Total Outflow (Purchases + Expenses)", "All purchases & expenses", rs(report.summary.totalOutflow)],
      ["Net Cashflow", "Total Collections - Total Outflow", rs(report.summary.netCashflow)],
    ],
  });

  let nextY = (doc.lastAutoTable?.finalY ?? 120) + 8;

  if (report.dailyExpenses.byHead.length > 0) {
    doc.setFontSize(11);
    doc.setTextColor(13, 31, 20);
    doc.text("Daily Expenses by Head", 14, nextY);
    autoTable(doc, {
      startY: nextY + 3,
      headStyles: { fillColor: [29, 56, 39], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5 },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
      head: [["Expense Head", "Entries", "Amount (INR)"]],
      body: report.dailyExpenses.byHead.map((h) => [h.head, String(h.count), rs(h.total)]),
    });
    nextY = (doc.lastAutoTable?.finalY ?? nextY + 20) + 8;
  }

  doc.setFontSize(11);
  doc.setTextColor(13, 31, 20);
  doc.text("Operations, Workforce & Stock Snapshot", 14, nextY);
  autoTable(doc, {
    startY: nextY + 3,
    headStyles: { fillColor: [29, 56, 39], textColor: [255, 255, 255] },
    styles: { fontSize: 8.5 },
    head: [["Area", "Summary"]],
    body: [
      ["Print Orders", `${report.orders.createdCount} created in period (${rs(report.orders.createdTotal)}) · ${report.orders.activeCount} currently active`],
      ["Workforce", `${report.workforce.activeEmployees} active employees · ${report.workforce.presentRecords} present records · ${report.workforce.approvedLeaves} approved leaves overlapping period`],
      ["Inventory / Stock", `${report.stock.totalActive} active items · ${report.stock.lowStockCount} at or below reorder level`],
    ],
  });

  if (report.sales.rows.length > 0) {
    doc.addPage();
    doc.setFontSize(12);
    doc.setTextColor(13, 31, 20);
    doc.text(`Daily Sales Details (${periodLabel})`, 14, 16);
    autoTable(doc, {
      startY: 21,
      headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
      styles: { fontSize: 8 },
      columnStyles: { 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" } },
      head: [["Date", "SL No", "Customer", "Product", "Qty", "Total", "Paid", "Balance"]],
      body: report.sales.rows.map((s) => [
        s.date,
        s.saleNumber,
        s.customerName,
        s.product,
        String(s.qty),
        rs(s.total),
        rs(s.paid),
        rs(s.balance),
      ]),
    });
  }

  if (report.purchases.rows.length > 0 || report.dailyExpenses.rows.length > 0) {
    doc.addPage();
    let y = 16;
    if (report.purchases.rows.length > 0) {
      doc.setFontSize(12);
      doc.setTextColor(13, 31, 20);
      doc.text(`Daily Purchases (${periodLabel})`, 14, y);
      autoTable(doc, {
        startY: y + 5,
        headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
        styles: { fontSize: 8 },
        columnStyles: { 5: { halign: "right" } },
        head: [["Date", "Ref #", "Supplier", "Particulars", "Mode", "Amount"]],
        body: report.purchases.rows.map((p) => [p.date, p.purchaseNumber, p.supplierName, p.particulars, p.mode, rs(p.amount)]),
      });
      y = (doc.lastAutoTable?.finalY ?? y + 30) + 10;
    }
    if (report.dailyExpenses.rows.length > 0) {
      doc.setFontSize(12);
      doc.setTextColor(13, 31, 20);
      doc.text(`Daily Expenses (${periodLabel})`, 14, y);
      autoTable(doc, {
        startY: y + 5,
        headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
        styles: { fontSize: 8 },
        columnStyles: { 5: { halign: "right" } },
        head: [["Date", "Ref #", "Head", "Particulars", "Mode", "Amount"]],
        body: report.dailyExpenses.rows.map((e) => [e.date, e.expenseNumber, e.head, e.particulars, e.mode, rs(e.amount)]),
      });
    }
  }

  doc.save(`SonicPrints-Report-${report.period.from}-to-${report.period.to}.pdf`);
}
