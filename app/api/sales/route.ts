import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { saleSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { createSale, listSales, readSalesFilters } from "@/services/sales.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readSalesFilters(new URL(request.url).searchParams);
    // Staff only ever see their own sales.
    const result = await listSales(filters, canManageSales(session.role) ? undefined : session.employeeId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const input = saleSchema.parse(await request.json());
    const sale = await createSale(input, {
      employeeId: session.employeeId,
      canManage: canManageSales(session.role),
    });
    return NextResponse.json({ sale }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
