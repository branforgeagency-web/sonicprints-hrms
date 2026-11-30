import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { dailyExpenseSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import {
  createDailyExpense,
  getExpenseHeads,
  listDailyExpenses,
  readDailyExpenseFilters,
} from "@/services/daily-expenses.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const filters = readDailyExpenseFilters(new URL(request.url).searchParams);
    // Staff see only expenses they paid.
    const [data, heads] = await Promise.all([
      listDailyExpenses(filters, canManageSales(session.role) ? undefined : session.employeeId),
      getExpenseHeads(),
    ]);
    return NextResponse.json({ ...data, heads });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const input = dailyExpenseSchema.parse(await request.json());
    const expense = await createDailyExpense(input, { employeeId: session.employeeId, canManage: canManageSales(session.role) });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
