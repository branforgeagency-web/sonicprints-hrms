import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { paymentSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { createPayment, listPayments, readPaymentFilters } from "@/services/payments.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readPaymentFilters(new URL(request.url).searchParams);
    // Staff see only payments they received.
    return NextResponse.json(await listPayments(filters, canManageSales(session.role) ? undefined : session.employeeId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const input = paymentSchema.parse(await request.json());
    const payment = await createPayment(input, { employeeId: session.employeeId, canManage: canManageSales(session.role) });
    return NextResponse.json({ payment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
