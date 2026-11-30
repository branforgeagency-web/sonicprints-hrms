import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Payment } from "@/models/Payment";
import { paymentUpdateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deletePayment } from "@/services/payments.service";

/** Only descriptive fields can be edited; amounts are changed by deleting and re-entering. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const input = paymentUpdateSchema.parse(await request.json());
    await connectDB();
    const payment = await Payment.findByIdAndUpdate(id, input, { new: true, runValidators: true }).lean();
    if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    return NextResponse.json({ payment });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deletePayment(id, session.employeeId);
    if (!deleted) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
