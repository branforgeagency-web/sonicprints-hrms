import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { ADMIN_CARD_KEYS, type AdminCardKey } from "@/lib/types/dashboard-details";
import { handleApiError } from "@/lib/utils/api-response";
import { getAdminCardDetails } from "@/services/dashboard-details.service";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin"]);
    const { searchParams } = new URL(request.url);
    const card = searchParams.get("card") as AdminCardKey | null;

    if (!card || !ADMIN_CARD_KEYS.includes(card)) {
      return NextResponse.json({ error: "Invalid dashboard card key" }, { status: 400 });
    }

    const data = await getAdminCardDetails(card);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
