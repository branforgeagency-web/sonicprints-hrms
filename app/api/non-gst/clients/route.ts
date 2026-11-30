import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Client } from "@/models/Client";
import { handleApiError } from "@/lib/utils/api-response";
import { requireNonGstSession } from "@/lib/auth/non-gst";

/** Client names for the bill form (read-only). */
export async function GET() {
  try {
    await requireNonGstSession();
    await connectDB();
    const clients = await Client.find({ status: "active" }).select("company name").sort({ company: 1 }).lean();
    return NextResponse.json({ clients });
  } catch (error) {
    return handleApiError(error);
  }
}
