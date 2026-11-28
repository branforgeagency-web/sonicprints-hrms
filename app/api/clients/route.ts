import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Client } from "@/models/Client";
import { clientSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { searchRegex } from "@/lib/utils/regex";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    await connectDB();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const status = searchParams.get("status");

    const query: Record<string, unknown> = {};
    if (status && status !== "all") query.status = status;
    if (search && search.trim()) {
      const regex = searchRegex(search);
      query.$or = [{ name: regex }, { company: regex }, { email: regex }];
    }

    const clients = await Client.find(query).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ clients });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const body = await request.json();
    const input = clientSchema.parse(body);

    await connectDB();
    const client = await Client.create(input);
    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
