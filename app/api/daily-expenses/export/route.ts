import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { listDailyExpenses, readDailyExpenseFilters } from "@/services/daily-expenses.service";

const MODE_LABEL: Record<string, string> = { cash: "Cash - Dr", upi: "UPI - Dr", neft: "NEFT - Dr" };

/** Daily expenses as Excel, in the same columns as the existing sheet, plus a summary by head. */
export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readDailyExpenseFilters(new URL(request.url).searchParams);
    const { expenses, totals, byHead } = await listDailyExpenses(filters, canManageSales(session.role) ? undefined : session.employeeId);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet("Daily Expenses");
    sheet.columns = [
      { header: "SLNO", key: "no", width: 22 },
      { header: "DATE", key: "date", width: 12 },
      { header: "PARTICULARS", key: "particulars", width: 62 },
      { header: "PAYMENT MODE", key: "mode", width: 12 },
      { header: "AMOUNT", key: "amount", width: 12 },
      { header: "TYPE", key: "type", width: 10 },
      { header: "EXPENSE HEAD", key: "head", width: 20 },
      { header: "STAFF", key: "staff", width: 14 },
      { header: "FOR CUSTOMER", key: "customer", width: 18 },
      { header: "PAID BY", key: "by", width: 14 },
    ];
    for (const e of expenses) {
      sheet.addRow({
        no: e.expenseNumber,
        date: new Date(e.date).toISOString().slice(0, 10),
        particulars: e.particulars,
        mode: MODE_LABEL[e.mode],
        amount: e.amount,
        type: e.gstType === "gst" ? "GST" : "NON GST",
        head: e.head,
        staff: e.staffName,
        customer: e.forCustomer,
        by: e.paidByName,
      });
    }
    const t = sheet.addRow({ mode: "TOTAL", amount: totals.total });
    t.font = { bold: true };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };
    sheet.getColumn("amount").numFmt = "#,##0.00";
    sheet.getColumn("particulars").alignment = { wrapText: true, vertical: "top" };
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1F14" } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    const summary = wb.addWorksheet("By Head");
    summary.columns = [
      { header: "EXPENSE HEAD", key: "head", width: 24 },
      { header: "ENTRIES", key: "count", width: 10 },
      { header: "AMOUNT", key: "total", width: 14 },
    ];
    byHead.forEach((h) => summary.addRow({ head: h._id, count: h.count, total: h.total }));
    const st = summary.addRow({ head: "TOTAL", count: totals.count, total: totals.total });
    st.font = { bold: true };
    summary.getColumn("total").numFmt = "#,##0.00";
    summary.getRow(1).font = { bold: true };
    for (const [label, v] of [["Cash", totals.cash], ["UPI", totals.upi], ["NEFT", totals.neft]] as const) {
      summary.addRow({ head: label, total: v });
    }

    const buffer = await wb.xlsx.writeBuffer();
    const range = [filters.from, filters.to].filter(Boolean).join("_to_") || "all";
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-daily-expenses-${range}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
