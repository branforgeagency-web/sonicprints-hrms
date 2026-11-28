import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Supplier } from "@/models/Supplier";
import { supplierSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { listSuppliers } from "@/services/stock.service";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const { searchParams } = new URL(request.url);
    const suppliers = await listSuppliers(
      searchParams.get("search") || undefined,
      searchParams.get("includeInactive") === "1"
    );
    return NextResponse.json({ suppliers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const body = await request.json();
    const input = supplierSchema.parse(body);
    await connectDB();
    const supplier = await Supplier.create(input);
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
