import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { cashCountSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { businessDate } from "@/lib/utils/dates";
import { getCashCountMonth, saveCashCount } from "@/services/cash-count.service";

export async function GET(request: Request) {
  try {
    await requireAuth();
    const month = new URL(request.url).searchParams.get("month") || businessDate().toISOString().slice(0, 7);
    return NextResponse.json(await getCashCountMonth(month));
  } catch (error) {
    return handleApiError(error);
  }
}

/** Save (or update) the count for a date. */
export async function PUT(request: Request) {
  try {
    const session = await requireAuth();
    const input = cashCountSchema.parse(await request.json());
    const count = await saveCashCount(input, { employeeId: session.employeeId });
    return NextResponse.json({ count });
  } catch (error) {
    return handleApiError(error);
  }
}
