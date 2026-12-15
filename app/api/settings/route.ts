import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Settings } from "@/models/Settings";
import { settingsSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";

export async function GET() {
  try {
    await requireAuth();
    await connectDB();
    let settings = await Settings.findOne({ key: "global" }).lean();
    if (!settings) {
      settings = await Settings.create({ key: "global" });
    }
    return NextResponse.json({ settings });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireSection("settings");
    const body = await request.json();
    const input = settingsSchema.parse(body);

    await connectDB();
    const settings = await Settings.findOneAndUpdate(
      { key: "global" },
      { ...input, key: "global" },
      { upsert: true, new: true, runValidators: true }
    ).lean();

    return NextResponse.json({ settings });
  } catch (error) {
    return handleApiError(error);
  }
}
