import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteCreditAccount, getCreditHistory } from "@/services/credits.service";

/** Credit history for one customer. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    return NextResponse.json({ history: await getCreditHistory(id) });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Delete a customer's credit account (only when its balance is 0). */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deleteCreditAccount(id);
    if (!deleted) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
