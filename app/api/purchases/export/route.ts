import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { listPurchases, readPurchaseFilters } from "@/services/purchases.service";

const MODE_LABEL: Record<string, string> = { cash: "Cash - Dr", upi: "UPI - Dr", neft: "NEFT - Dr" };

/** Daily purchases as Excel, in the same columns as the existing sheet. */
export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readPurchaseFilters(new URL(request.url).searchParams);
    const { purchases, totals } = await listPurchases(filters, canManageSales(session.role) ? undefined : session.employeeId);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet("Daily Purchases");
    sheet.columns = [
      { header: "SL NO", key: "no", width: 24 },
      { header: "DATE", key: "date", width: 12 },
      { header: "PARTICULARS", key: "particulars", width: 60 },
      { header: "PAYMENT MODE", key: "mode", width: 12 },
      { header: "AMOUNT", key: "amount", width: 13 },
      { header: "GST", key: "gst", width: 10 },
      { header: "GST AMOUNT", key: "gstAmount", width: 11 },
      { header: "REMARK", key: "remark", width: 26 },
      { header: "SUPPLIER", key: "supplier", width: 22 },
      { header: "BILL NO", key: "bill", width: 12 },
      { header: "FOR CUSTOMER", key: "customer", width: 20 },
      { header: "ADDED TO STOCK", key: "stock", width: 34 },
      { header: "PAID BY", key: "by", width: 14 },
    ];
    for (const p of purchases) {
      sheet.addRow({
        no: p.purchaseNumber,
        date: new Date(p.date).toISOString().slice(0, 10),
        particulars: p.particulars,
        mode: MODE_LABEL[p.mode],
        amount: p.amount,
        gst: p.gstType === "inclusive" ? "Inc GST" : "Excl GST",
        gstAmount: p.gstAmount || null,
        remark: p.remark,
        supplier: p.supplierName,
        bill: p.billNumber,
        customer: p.forCustomer,
        stock: p.stockLines.map((l) => `${l.itemName} × ${l.qty} ${l.unit}`).join(", "),
        by: p.paidByName,
      });
    }
    const t = sheet.addRow({ mode: "TOTAL", amount: totals.total, gstAmount: totals.gst || null });
    t.font = { bold: true };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };
    sheet.addRow({});
    for (const [label, v] of [["Cash", totals.cash], ["UPI", totals.upi], ["NEFT", totals.neft]] as const) {
      sheet.addRow({ mode: label, amount: v });
    }
    sheet.getColumn("amount").numFmt = "#,##0.00";
    sheet.getColumn("gstAmount").numFmt = "#,##0.00";
    sheet.getColumn("particulars").alignment = { wrapText: true, vertical: "top" };
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1F14" } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    const buffer = await wb.xlsx.writeBuffer();
    const range = [filters.from, filters.to].filter(Boolean).join("_to_") || "all";
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-purchases-${range}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
