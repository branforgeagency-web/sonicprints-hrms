import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { stockItemSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { deleteStockItem, updateStockItem } from "@/services/stock.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSection("stock");
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(stockItemSchema.partial().parse(body), body);
    const item = await updateStockItem(id, input);
    if (!item) {
      return NextResponse.json({ error: "Stock item not found" }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    const deleted = await deleteStockItem(id);
    if (!deleted) {
      return NextResponse.json({ error: "Stock item not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
