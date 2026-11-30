import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { listSales, readSalesFilters } from "@/services/sales.service";

/** Daily Sales Report as Excel, in the same column order as the paper/Excel register. */
export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readSalesFilters(new URL(request.url).searchParams);
    const { sales, totals } = await listSales(filters, canManageSales(session.role) ? undefined : session.employeeId);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet("Daily Sales");
    sheet.columns = [
      { header: "SL NO", key: "saleNumber", width: 18 },
      { header: "DATE", key: "date", width: 12 },
      { header: "BY STAFF", key: "staffName", width: 14 },
      { header: "CUSTOMER TYPE", key: "customerType", width: 17 },
      { header: "CUSTOMER NAME", key: "customerName", width: 26 },
      { header: "PRODUCT", key: "product", width: 32 },
      { header: "UOM", key: "uom", width: 8 },
      { header: "QTY", key: "qty", width: 8 },
      { header: "RATE", key: "rate", width: 10 },
      { header: "SUB TOTAL", key: "subTotal", width: 12 },
      { header: "DESIGNING CHARGES", key: "designingCharges", width: 12 },
      { header: "CUTTING CHARGES", key: "cuttingCharges", width: 12 },
      { header: "GST %", key: "gstRate", width: 7 },
      { header: "GST", key: "gstAmount", width: 10 },
      { header: "TOTAL", key: "total", width: 12 },
      { header: "CASH", key: "cash", width: 11 },
      { header: "UPI", key: "upi", width: 11 },
      { header: "NEFT", key: "neft", width: 11 },
      { header: "CREDIT USED", key: "credit", width: 11 },
      { header: "BALANCE", key: "balance", width: 12 },
      { header: "STOCK USED", key: "stockUsed", width: 22 },
      { header: "REMARKS", key: "remarks", width: 20 },
      { header: "PAYMENT DATE", key: "paymentDate", width: 13 },
      { header: "NOTES", key: "notes", width: 24 },
    ];
    const iso = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
    for (const s of sales) {
      sheet.addRow({
        ...s,
        date: iso(s.date),
        paymentDate: iso(s.paymentDate),
        stockUsed: s.stockItemName ? `${s.stockItemName} × ${s.stockQty} ${s.stockUnit}` : "",
      });
    }
    const totalRow = sheet.addRow({
      saleNumber: `TOTAL (${totals.count})`,
      qty: totals.qty,
      subTotal: totals.subTotal,
      designingCharges: totals.designingCharges,
      cuttingCharges: totals.cuttingCharges,
      gstAmount: totals.gstAmount,
      total: totals.total,
      cash: totals.cash,
      upi: totals.upi,
      neft: totals.neft,
      credit: totals.credit,
      balance: totals.balance,
    });
    totalRow.font = { bold: true };
    totalRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };
    ["rate", "subTotal", "designingCharges", "cuttingCharges", "gstAmount", "total", "cash", "upi", "neft", "credit", "balance"].forEach(
      (k) => (sheet.getColumn(k).numFmt = "#,##0.00")
    );
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1F14" } };
    header.alignment = { wrapText: true, vertical: "middle" };
    header.height = 30;
    sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

    const buffer = await wb.xlsx.writeBuffer();
    const range = [filters.from, filters.to].filter(Boolean).join("_to_") || "all";
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-daily-sales-${range}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
