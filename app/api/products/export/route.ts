import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireSection } from "@/lib/auth/require-section";
import { handleApiError } from "@/lib/utils/api-response";
import { listProducts } from "@/services/products.service";

/** Rate list as Excel, in the same columns as the existing sheet. */
export async function GET() {
  try {
    await requireSection("products");
    const { products } = await listProducts({ includeInactive: false });
    const wb = new ExcelJS.Workbook();
    wb.creator = "Sonic Prints HRMS";
    const sheet = wb.addWorksheet("Products");
    sheet.columns = [
      { header: "SL NO", key: "sl", width: 7 },
      { header: "ITEM CODE", key: "code", width: 11 },
      { header: "MACHINE", key: "machine", width: 18 },
      { header: "PRODUCT NAME", key: "name", width: 46 },
      { header: "UOM", key: "uom", width: 8 },
      { header: "AGENT RATE", key: "agentRate", width: 12 },
      { header: "REGULAR CUSTOMER RATE", key: "regularRate", width: 14 },
      { header: "TF RATE", key: "tfRate", width: 10 },
      { header: "CUSTOMER RATE", key: "customerRate", width: 12 },
      { header: "STOCK MATERIAL", key: "stock", width: 24 },
    ];
    products.forEach((p, i) => {
      const s = p.stockItem as unknown as { name?: string; unit?: string } | null;
      sheet.addRow({
        sl: i + 1,
        code: p.code,
        machine: p.machine,
        name: p.name,
        uom: p.uom,
        agentRate: p.agentRate || null,
        regularRate: p.regularRate || null,
        tfRate: p.tfRate || null,
        customerRate: p.customerRate || null,
        stock: s?.name ? `${s.name} × ${p.stockPerUnit} ${s.unit ?? ""}` : "",
      });
    });
    ["agentRate", "regularRate", "tfRate", "customerRate"].forEach((k) => (sheet.getColumn(k).numFmt = "#,##0.00"));
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1F14" } };
    header.alignment = { wrapText: true, vertical: "middle" };
    header.height = 30;
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sonicprints-products.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
