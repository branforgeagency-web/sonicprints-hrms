import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { importStarterProducts } from "@/services/products.service";

/** Load the starter product list from the rate sheet (skips anything already there). */
export async function POST() {
  try {
    await requireSection("products");
    await requireRoles(SALES_MANAGER_ROLES);
    return NextResponse.json(await importStarterProducts());
  } catch (error) {
    return handleApiError(error);
  }
}
