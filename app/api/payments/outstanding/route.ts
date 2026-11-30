import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { getOutstandingSales } from "@/services/sales.service";
import { getCreditBalance } from "@/services/credits.service";

/** Unpaid Daily Sales and current credit for a customer (payment form). */
export async function GET(request: Request) {
  try {
    await requireAuth();
    const name = new URL(request.url).searchParams.get("name") ?? "";
    const [sales, credit] = await Promise.all([getOutstandingSales(name), getCreditBalance(name)]);
    return NextResponse.json({ sales, credit: credit.balance });
  } catch (error) {
    return handleApiError(error);
  }
}
