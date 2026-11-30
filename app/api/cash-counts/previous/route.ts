import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { getLastCountBefore } from "@/services/cash-count.service";

export async function GET(request: Request) {
  try {
    await requireAuth();
    const date = new URL(request.url).searchParams.get("date") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Date is required" }, { status: 400 });
    return NextResponse.json({ count: await getLastCountBefore(date) });
  } catch (error) {
    return handleApiError(error);
  }
}
