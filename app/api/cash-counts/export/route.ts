import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { businessDate } from "@/lib/utils/dates";
import { COIN_VALUES, NOTE_VALUES } from "@/models/CashCount";
import { getCashCountMonth } from "@/services/cash-count.service";

/** Month of cash counts in the same layout as the existing sheet. */
export async function GET(request: Request) {
  try {
    await requireAuth();
    const month = new URL(request.url).searchParams.get("month") || businessDate().toISOString().slice(0, 7);
    const { days } = await getCashCountMonth(month);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet(`Cash ${month}`);
    const head1 = ["AMOUNT", ...NOTE_VALUES, "NOTES TOTAL", ...COIN_VALUES, "COIN TOTAL", "NET TOTAL", "OPENING CASH", "CASH RECEIVED", "CASH EXPENSES", "CASH PURCHASE", "EXPECTED", "SHORT / EXCESS", "REMARKS"];
    const head2 = ["DATE", "NOTES", "", "", "", "", "", "", "COINS", "", "", "", "", "", "(OPENING + RECEIVED) - (EXPENSES + PURCHASE)", "", "", "", "", "", ""];
    sheet.addRow(head1).font = { bold: true };
    sheet.addRow(head2).font = { bold: true, italic: true };
    sheet.mergeCells(2, 2, 2, 7);
    sheet.mergeCells(2, 9, 2, 12);
    for (const d of days) {
      if (!d.count) continue;
      const c = d.count;
      const dt = new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).replace(/ /g, "-");
      sheet.addRow([
        dt,
        ...NOTE_VALUES.map((v) => c.notes?.[String(v)] ?? 0),
        c.notesTotal,
        ...COIN_VALUES.map((v) => c.coins?.[String(v)] ?? 0),
        c.coinsTotal,
        c.total,
        d.opening,
        d.received,
        d.expenses,
        d.purchases,
        d.expected,
        d.difference,
        c.remarks,
      ]);
    }
    sheet.mergeCells(2, 15, 2, 19);
    [8, 13, 14, 15, 16, 17, 18, 19, 20].forEach((col) => (sheet.getColumn(col).numFmt = "#,##0.00"));
    sheet.getColumn(1).width = 13;
    [8, 13, 14].forEach((col) => (sheet.getColumn(col).width = 13));
    [15, 16, 17, 18, 19, 20].forEach((col) => (sheet.getColumn(col).width = 15));
    sheet.getColumn(21).width = 28;
    for (const r of [1, 2]) {
      sheet.getRow(r).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F4EF" } };
      sheet.getRow(r).alignment = { horizontal: "center" };
    }
    sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 2 }];

    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-cash-count-${month}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
