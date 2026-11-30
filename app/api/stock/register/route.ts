import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { stockRegisterCellSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { getMonthlyRegister, setRegisterCell } from "@/services/stock.service";
import { businessDate } from "@/lib/utils/dates";

function currentMonth() {
  return businessDate().toISOString().slice(0, 7);
}

export async function GET(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const { searchParams } = new URL(request.url);
    const register = await getMonthlyRegister(searchParams.get("month") || currentMonth(), {
      category: searchParams.get("category") || undefined,
    });
    return NextResponse.json({ register });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Set one cell of the register (item + date + used/waste/purchased) to a new total. */
export async function POST(request: Request) {
  try {
    const session = await requireRoles(["admin", "manager"]);
    const input = stockRegisterCellSchema.parse(await request.json());
    const result = await setRegisterCell(input, session.employeeId);
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
