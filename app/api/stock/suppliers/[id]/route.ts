import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Supplier } from "@/models/Supplier";
import { supplierSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { deleteSupplier } from "@/services/stock.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSection("stock");
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(supplierSchema.partial().parse(body), body);
    await connectDB();
    const supplier = await Supplier.findByIdAndUpdate(id, input, {
      new: true,
      runValidators: true,
    }).lean();
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ supplier });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    const deleted = await deleteSupplier(id);
    if (!deleted) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
