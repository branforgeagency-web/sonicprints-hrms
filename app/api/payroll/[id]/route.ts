import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { payrollStatusSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { updatePayrollStatus } from "@/services/payroll.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = payrollStatusSchema.parse(body);

    const updated = await updatePayrollStatus(
      id,
      input.status,
      input.paymentDate,
      input.paymentReference
    );

    if (!updated) {
      return NextResponse.json({ error: "Payroll record not found" }, { status: 404 });
    }

    return NextResponse.json({ payroll: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
