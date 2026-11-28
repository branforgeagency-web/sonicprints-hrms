import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { attendanceCheckSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import {
  checkInEmployee,
  checkOutEmployee,
  listAttendance,
  recordManualAttendance,
} from "@/services/attendance.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);
    const canViewAll = ["admin", "hr", "manager"].includes(session.role);

    const employeeIdParam = searchParams.get("employeeId") || undefined;
    const employeeId = canViewAll ? employeeIdParam : session.employeeId;

    const records = await listAttendance({
      employeeId,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      status: searchParams.get("status") || undefined,
    });

    return NextResponse.json({ records });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const input = attendanceCheckSchema.parse(body);

    if (input.action === "check-in") {
      const record = await checkInEmployee(session.employeeId, input.notes);
      return NextResponse.json({ record }, { status: 201 });
    }

    if (input.action === "check-out") {
      const record = await checkOutEmployee(session.employeeId, input.notes);
      return NextResponse.json({ record });
    }

    if (!["admin", "hr", "manager"].includes(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!input.employeeId || !input.date || !input.status) {
      return NextResponse.json(
        { error: "employeeId, date, and status are required for manual entry" },
        { status: 400 }
      );
    }

    const record = await recordManualAttendance({
      employeeId: input.employeeId,
      date: input.date,
      status: input.status,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      notes: input.notes,
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
