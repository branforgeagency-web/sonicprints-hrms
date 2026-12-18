import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { productSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { SALES_MANAGER_ROLES } from "@/lib/permissions/sales";
import { deleteProduct, updateProduct } from "@/services/products.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSection("products");
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const body = await request.json();
    const product = await updateProduct(id, pickProvided(productSchema.partial().parse(body), body));
    if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    return NextResponse.json({ product });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSection("products");
    await requireRoles(SALES_MANAGER_ROLES);
    const { id } = await context.params;
    const deleted = await deleteProduct(id);
    if (!deleted) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
