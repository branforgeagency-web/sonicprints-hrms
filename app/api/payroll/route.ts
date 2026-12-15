import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { payrollGenerateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { generatePayroll, listPayrolls } from "@/services/payroll.service";

export async function GET(request: Request) {
  try {
    await requireSection("payroll");
    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") || undefined;

    const monthStr = searchParams.get("month");
    const yearStr = searchParams.get("year");

    const payrolls = await listPayrolls({
      employeeId,
      month: monthStr ? Number(monthStr) : undefined,
      year: yearStr ? Number(yearStr) : undefined,
      status: searchParams.get("status") || undefined,
    });

    return NextResponse.json({ payrolls });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSection("payroll");
    const body = await request.json();
    const input = payrollGenerateSchema.parse(body);
    const { payrolls, skipped } = await generatePayroll(input);
    return NextResponse.json({ payrolls, skipped }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
