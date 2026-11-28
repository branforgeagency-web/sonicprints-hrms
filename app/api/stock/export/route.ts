import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { listMovements, listStockItems } from "@/services/stock.service";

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
    const type = searchParams.get("type") === "movements" ? "movements" : "items";

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Sonic Prints HRMS";
    workbook.created = new Date();

    if (type === "items") {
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
        "Content-Disposition": `attachment; filename="sonicprints-stock-${type}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
