import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { autoLinkProductsToStock } from "@/services/products.service";

/** Match unlinked products (e.g. "130 GSM - SS") to Stock items (e.g. "130 GSM") at 1 per unit. */
export async function POST() {
  try {
    await requireSection("products");
    await requireRoles(SALES_MANAGER_ROLES);
    return NextResponse.json(await autoLinkProductsToStock());
  } catch (error) {
    return handleApiError(error);
  }
}
