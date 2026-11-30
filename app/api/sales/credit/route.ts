import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { getCreditBalance } from "@/services/credits.service";

/** Available credit for a customer name (shown in the sale form to all staff). */
export async function GET(request: Request) {
  try {
    await requireAuth();
    const name = new URL(request.url).searchParams.get("name") ?? "";
    const { balance } = await getCreditBalance(name);
    return NextResponse.json({ balance });
  } catch (error) {
    return handleApiError(error);
  }
}
