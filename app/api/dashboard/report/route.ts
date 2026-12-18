import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { getExecutiveReportData } from "@/services/executive-report.service";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin"]);
    const { searchParams } = new URL(request.url);
    const data = await getExecutiveReportData(searchParams.get("from"), searchParams.get("to"));
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
