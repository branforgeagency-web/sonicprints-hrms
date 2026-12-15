import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteCashCount, updateCashCount } from "@/services/cash-count.service";
import { cashCountSchema } from "@/lib/validations/schemas";

export async function PATCH(request: Request, context: { params: Promise<{ date: string }> }) {
  try {
    const session = await requireAuth();
    const { date } = await context.params;
    const input = cashCountSchema.parse(await request.json());
    if (input.date !== date) {
      return NextResponse.json({ error: "The date in the request does not match the cash count." }, { status: 400 });
    }
    const count = await updateCashCount(input, { employeeId: session.employeeId });
    if (!count) return NextResponse.json({ error: "No count for that date" }, { status: 404 });
    return NextResponse.json({ count });
  } catch (error) {
    return handleApiError(error);
  }
}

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
