import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { invoiceMonthLabel, listPayments, readPaymentFilters, transactionText } from "@/services/payments.service";

const MODE_LABEL: Record<string, string> = { cash: "Cash - Cr", upi: "UPI - Cr", neft: "NEFT - Cr" };

/** Payments register as Excel, in the same columns as the existing sheet. */
export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readPaymentFilters(new URL(request.url).searchParams);
    const { payments, totals } = await listPayments(filters, canManageSales(session.role) ? undefined : session.employeeId);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet("Payments");
    sheet.columns = [
      { header: "SLNO", key: "no", width: 22 },
      { header: "DATE", key: "date", width: 13 },
      { header: "PARTICULARS", key: "particulars", width: 60 },
      { header: "PAYMENT MODE", key: "mode", width: 12 },
      { header: "AMOUNT", key: "amount", width: 13 },
      { header: "TRANSACTION", key: "txn", width: 48 },
      { header: "Invoice Month", key: "invoiceMonth", width: 14 },
      { header: "APPLIED TO SALES", key: "applied", width: 30 },
      { header: "RECEIVED BY", key: "by", width: 14 },
    ];
    for (const p of payments) {
      const d = new Date(p.date);
      sheet.addRow({
        no: p.paymentNumber,
        date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/ /g, "-"),
        particulars: p.particulars,
        mode: MODE_LABEL[p.mode],
        amount: p.amount,
        txn: transactionText(p),
        invoiceMonth: invoiceMonthLabel(p.invoiceMonths),
        applied: [
          ...p.allocations.map((a) => `${a.saleNumber} ₹${a.amount}`),
          ...(p.creditAdded ? [`Credit ₹${p.creditAdded}`] : []),
        ].join(", "),
        by: p.receivedByName,
      });
    }
    const t = sheet.addRow({ mode: "TOTAL", amount: totals.total });
    t.font = { bold: true };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };
    sheet.addRow({});
    for (const [label, v] of [["Cash", totals.cash], ["UPI", totals.upi], ["NEFT", totals.neft]] as const) {
      sheet.addRow({ mode: label, amount: v });
    }
    sheet.getColumn("amount").numFmt = "#,##0.00";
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
        "Content-Disposition": `attachment; filename="sonicprints-payments-${range}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
