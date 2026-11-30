import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { saleSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteSale, updateSale } from "@/services/sales.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(saleSchema.partial().parse(body), body);
    const sale = await updateSale(id, input, session.employeeId);
    if (!sale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    return NextResponse.json({ sale });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deleteSale(id, session.employeeId);
    if (!deleted) return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
