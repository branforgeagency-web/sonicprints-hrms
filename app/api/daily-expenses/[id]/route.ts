import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { dailyExpenseUpdateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteDailyExpense, updateDailyExpense } from "@/services/daily-expenses.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const expense = await updateDailyExpense(id, dailyExpenseUpdateSchema.parse(await request.json()));
    if (!expense) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    return NextResponse.json({ expense });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deleteDailyExpense(id);
    if (!deleted) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
