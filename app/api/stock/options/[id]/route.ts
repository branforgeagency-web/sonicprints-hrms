import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { removeStockOption } from "@/services/stock-options.service";

/** Only admins can remove dropdown values, and only when no item uses them. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    return NextResponse.json(await removeStockOption(id));
  } catch (error) {
    return handleApiError(error);
  }
}
