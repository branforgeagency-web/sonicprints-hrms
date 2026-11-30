import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { purchaseUpdateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deletePurchase, updatePurchase } from "@/services/purchases.service";

/** Descriptive fields only; delete and re-enter to change the amount, mode or stock. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const purchase = await updatePurchase(id, purchaseUpdateSchema.parse(await request.json()));
    if (!purchase) return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
    return NextResponse.json({ purchase });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deletePurchase(id, session.employeeId);
    if (!deleted) return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
