import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { purchaseSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { createPurchase, listPurchases, readPurchaseFilters } from "@/services/purchases.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readPurchaseFilters(new URL(request.url).searchParams);
    // Staff see only purchases they paid for.
    return NextResponse.json(await listPurchases(filters, canManageSales(session.role) ? undefined : session.employeeId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const input = purchaseSchema.parse(await request.json());
    const purchase = await createPurchase(input, { employeeId: session.employeeId, canManage: canManageSales(session.role) });
    return NextResponse.json({ purchase }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
