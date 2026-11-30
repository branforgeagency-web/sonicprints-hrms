import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { getMonthlyRegister, listMovements, listStockItems } from "@/services/stock.service";
import { businessDate } from "@/lib/utils/dates";

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F4EF" } };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("type");
    const type = rawType === "movements" ? "movements" : rawType === "register" ? "register" : "items";
    const month = searchParams.get("month") || businessDate().toISOString().slice(0, 7);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Sonic Prints HRMS";
    workbook.created = new Date();

    if (type === "register") {
      await buildRegisterSheet(workbook, month, searchParams.get("category") || undefined);
    } else if (type === "items") {
      const sheet = workbook.addWorksheet("Current Stock");
      sheet.columns = [
        { header: "SKU", key: "sku", width: 14 },
        { header: "Item", key: "name", width: 30 },
        { header: "Category", key: "category", width: 14 },
        { header: "Unit", key: "unit", width: 10 },
        { header: "In Stock", key: "currentQty", width: 12 },
        { header: "Reorder Level", key: "reorderLevel", width: 14 },
        { header: "Avg Cost (INR)", key: "avgCost", width: 15 },
        { header: "Stock Value (INR)", key: "stockValue", width: 17 },
        { header: "Location", key: "location", width: 16 },
        { header: "Status", key: "status", width: 14 },
      ];
      const items = await listStockItems({ includeInactive: true });
      let total = 0;
      for (const i of items) {
        total += i.stockValue;
        sheet.addRow({
          sku: i.sku,
          name: i.name,
          category: i.category,
          unit: i.unit,
          currentQty: i.currentQty,
          reorderLevel: i.reorderLevel,
          avgCost: i.avgCost,
          stockValue: i.stockValue,
          location: i.location,
          status: !i.isActive ? "Inactive" : i.currentQty <= 0 ? "Out of stock" : i.isLow ? "Low stock" : "OK",
        });
      }
      const totalRow = sheet.addRow({ name: "Total stock value", stockValue: Math.round(total * 100) / 100 });
      totalRow.font = { bold: true };
      ["avgCost", "stockValue"].forEach((k) => (sheet.getColumn(k).numFmt = "#,##0.00"));
      styleHeader(sheet);
    } else {
      const sheet = workbook.addWorksheet("Stock Movements");
      sheet.columns = [
        { header: "Date", key: "date", width: 12 },
        { header: "SKU", key: "sku", width: 14 },
        { header: "Item", key: "item", width: 28 },
        { header: "Type", key: "type", width: 12 },
        { header: "Quantity", key: "quantity", width: 11 },
        { header: "Unit", key: "unit", width: 9 },
        { header: "Unit Cost", key: "unitCost", width: 12 },
        { header: "Total Cost", key: "totalCost", width: 13 },
        { header: "Balance After", key: "balanceAfter", width: 14 },
        { header: "Order", key: "order", width: 14 },
        { header: "Supplier", key: "supplier", width: 20 },
        { header: "Bill No.", key: "billNumber", width: 14 },
        { header: "Reason", key: "reason", width: 16 },
        { header: "Notes", key: "notes", width: 30 },
        { header: "Entered By", key: "createdBy", width: 18 },
      ];
      const movements = await listMovements({
        itemId: searchParams.get("itemId") || undefined,
        type: searchParams.get("movementType") || undefined,
        from: searchParams.get("from") || undefined,
        to: searchParams.get("to") || undefined,
        limit: 5000,
      });
      for (const m of movements) {
        const item = m.item as unknown as { sku?: string; name?: string; unit?: string } | null;
        const order = m.order as unknown as { orderNumber?: string } | null;
        const supplier = m.supplier as unknown as { name?: string } | null;
        const by = m.createdBy as unknown as { name?: string } | null;
        sheet.addRow({
          date: new Date(m.date).toISOString().slice(0, 10),
          sku: item?.sku ?? "—",
          item: item?.name ?? "—",
          type: m.type,
          quantity: m.quantity,
          unit: item?.unit ?? "",
          unitCost: m.unitCost,
          totalCost: m.totalCost,
          balanceAfter: m.balanceAfter,
          order: order?.orderNumber ?? "",
          supplier: supplier?.name ?? "",
          billNumber: m.billNumber,
          reason: m.reason ?? "",
          notes: m.notes,
          createdBy: by?.name ?? "",
        });
      }
      ["unitCost", "totalCost"].forEach((k) => (sheet.getColumn(k).numFmt = "#,##0.00"));
      styleHeader(sheet);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-stock-${type}-${type === "register" ? month : new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Same layout as the paper/Excel register: materials across, 3 rows (USED / WASTE / PURCHASED) per day. */
async function buildRegisterSheet(workbook: ExcelJS.Workbook, month: string, category?: string) {
  const register = await getMonthlyRegister(month, { category });
  const [y, m] = month.split("-").map(Number);
  const monthLabel = MONTH_NAMES[m - 1];
  const sheet = workbook.addWorksheet(`${monthLabel} ${y}`);
  const items = register.items;
  const n = items.length;

  sheet.columns = [
    { key: "date", width: 14 },
    { key: "status", width: 18 },
    ...items.map((_, i) => ({ key: `c${i}`, width: 12 })),
  ];

  const header = sheet.addRow(["DATE", "STATUS", ...items.map((i) => `${i.name}\n(${i.unit})`)]);
  header.font = { bold: true };
  header.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
  header.height = 42;
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F4EF" } };

  const title = sheet.addRow([`${new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", { month: "long", timeZone: "UTC" })} ${y}`]);
  title.font = { bold: true, size: 12 };

  const opening = sheet.addRow([`${monthLabel.toUpperCase()} OPENING STOCK`, "", ...items.map((i) => i.opening)]);
  opening.font = { bold: true };
  opening.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };

  const anyAdjusted = items.some((i) => i.totals.adjusted !== 0);
  for (let d = 1; d <= register.daysInMonth; d++) {
    const label = `${monthLabel} - ${String(d).padStart(2, "0")}`;
    const isSunday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
    const kinds: Array<["used" | "waste" | "purchased" | "adjusted", string]> = [
      ["used", "USED"],
      ["waste", "WASTE"],
      ["purchased", "PURCHASED"],
    ];
    if (items.some((i) => (i.days[d]?.adjusted ?? 0) !== 0)) kinds.push(["adjusted", "ADJUSTED (+/-)"]);
    kinds.forEach(([kind, status], idx) => {
      const row = sheet.addRow([
        idx === 0 ? label : "",
        status,
        ...items.map((i) => {
          const v = i.days[d]?.[kind] ?? 0;
          return v === 0 ? null : v;
        }),
      ]);
      if (idx === 0) row.getCell(1).font = { bold: true };
      if (isSunday) row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7F7F7" } };
    });
  }

  const closingLabel = `${monthLabel.toUpperCase()} MONTH CLOSING`;
  const totals: Array<[string, (i: (typeof items)[number]) => number]> = [
    ["TOTAL USED", (i) => i.totals.used],
    ["TOTAL WASTED", (i) => i.totals.waste],
    ["TOTAL PURCHASED", (i) => i.totals.purchased],
  ];
  if (anyAdjusted) totals.push(["TOTAL ADJUSTED", (i) => i.totals.adjusted]);
  totals.push(["CLOSING STOCK", (i) => i.closing]);
  totals.forEach(([status, pick], idx) => {
    const row = sheet.addRow([idx === 0 ? closingLabel : "", status, ...items.map(pick)]);
    row.font = { bold: true };
    if (status === "CLOSING STOCK") {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3EF" } };
      items.forEach((i, c) => {
        if (i.closing <= i.reorderLevel) row.getCell(c + 3).font = { bold: true, color: { argb: "FFB42318" } };
      });
    }
  });

  sheet.eachRow((row) => {
    for (let c = 1; c <= n + 2; c++) {
      row.getCell(c).border = {
        top: { style: "thin", color: { argb: "FFE5E2DC" } },
        bottom: { style: "thin", color: { argb: "FFE5E2DC" } },
        left: { style: "thin", color: { argb: "FFE5E2DC" } },
        right: { style: "thin", color: { argb: "FFE5E2DC" } },
      };
    }
  });
  sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
}
