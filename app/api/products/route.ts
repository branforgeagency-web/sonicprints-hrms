import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { productSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { createProduct, listProducts } from "@/services/products.service";

export async function GET(request: Request) {
  try {
    await requireSection("products");
    const sp = new URL(request.url).searchParams;
    return NextResponse.json(
      await listProducts({
        search: sp.get("search") || undefined,
        machine: sp.get("machine") || undefined,
        includeInactive: sp.get("includeInactive") === "1",
      })
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSection("products");
    await requireRoles(SALES_MANAGER_ROLES);
    const product = await createProduct(productSchema.parse(await request.json()));
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
