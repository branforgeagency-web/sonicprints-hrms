import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { stockOptionSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { createStockOption, listStockOptions } from "@/services/stock-options.service";

/** Category / unit dropdown values for stock items. */
export async function GET() {
  try {
    await requireSection("stock");
    return NextResponse.json(await listStockOptions());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSection("stock");
    const input = stockOptionSchema.parse(await request.json());
    const option = await createStockOption(input, session.employeeId);
    return NextResponse.json({ option }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
