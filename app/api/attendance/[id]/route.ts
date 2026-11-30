import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Attendance } from "@/models/Attendance";
import { handleApiError } from "@/lib/utils/api-response";

/** Admin / HR: remove an attendance record (e.g. a wrong manual entry). */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(["admin", "hr"]);
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid record" }, { status: 400 });
    await connectDB();
    const deleted = await Attendance.findByIdAndDelete(id).lean();
    if (!deleted) return NextResponse.json({ error: "Attendance record not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
