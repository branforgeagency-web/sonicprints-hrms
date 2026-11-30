import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteCashCount } from "@/services/cash-count.service";

export async function DELETE(_request: Request, context: { params: Promise<{ date: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { date } = await context.params;
    const deleted = await deleteCashCount(date);
    if (!deleted) return NextResponse.json({ error: "No count for that date" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
