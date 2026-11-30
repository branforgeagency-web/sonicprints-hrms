import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { handleApiError } from "@/lib/utils/api-response";
import { canManageSales } from "@/lib/permissions/sales";
import { getSaleSuggestions } from "@/services/sales.service";

/** Quick-pick lists for the sale form; managers also get the staff list for filtering. */
export async function GET() {
  try {
    const session = await requireAuth();
    const suggestions = await getSaleSuggestions();
    let staff: Array<{ _id: string; name: string }> = [];
    if (canManageSales(session.role)) {
      await connectDB();
      const rows = await Employee.find({ status: { $nin: ["terminated", "resigned"] } })
        .select("name")
        .sort({ name: 1 })
        .lean();
      staff = rows.map((r) => ({ _id: String(r._id), name: r.name }));
    }
    return NextResponse.json({ ...suggestions, staff });
  } catch (error) {
    return handleApiError(error);
  }
}
