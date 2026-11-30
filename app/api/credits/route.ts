import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { creditAdjustSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { adjustCredit, listCreditAccounts } from "@/services/credits.service";

/** Customer credit balances (Admin / Manager). */
export async function GET(request: Request) {
  try {
    await requireRoles(SALES_MANAGER_ROLES);
    const accounts = await listCreditAccounts(new URL(request.url).searchParams.get("search") ?? undefined);
    return NextResponse.json({ accounts });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Give credit (positive amount) or reduce it (negative amount). */
export async function POST(request: Request) {
  try {
    const session = await requireRoles(SALES_MANAGER_ROLES);
    const input = creditAdjustSchema.parse(await request.json());
    const account = await adjustCredit(input, session.employeeId);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
