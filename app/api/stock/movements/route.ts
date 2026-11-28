import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { stockMovementSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { listMovements, recordMovement } from "@/services/stock.service";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const { searchParams } = new URL(request.url);
    const movements = await listMovements({
      itemId: searchParams.get("itemId") || undefined,
      orderId: searchParams.get("orderId") || undefined,
      supplierId: searchParams.get("supplierId") || undefined,
      type: searchParams.get("type") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    });
    return NextResponse.json({ movements });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRoles(["admin", "manager"]);
    const body = await request.json();
    const input = stockMovementSchema.parse(body);
    const movement = await recordMovement(input, session.employeeId);
    return NextResponse.json({ movement }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
