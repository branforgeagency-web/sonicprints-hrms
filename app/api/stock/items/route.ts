import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { stockItemSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { createStockItem, listStockItems } from "@/services/stock.service";

export async function GET(request: Request) {
  try {
    await requireSection("stock");
    const { searchParams } = new URL(request.url);
    const items = await listStockItems({
      search: searchParams.get("search") || undefined,
      category: searchParams.get("category") || undefined,
      lowStock: ["1", "true"].includes(searchParams.get("lowStock") ?? ""),
      includeInactive: searchParams.get("includeInactive") === "1",
    });
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSection("stock");
    const body = await request.json();
    const input = stockItemSchema.parse(body);
    const item = await createStockItem(input, session.employeeId);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
