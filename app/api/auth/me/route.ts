import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  await connectDB();
  const employee = await Employee.findById(session.employeeId).lean();
  return NextResponse.json({
    user: employee
      ? {
          id: String(employee._id),
          employeeCode: employee.employeeCode,
          name: employee.name,
          email: employee.email,
          role: employee.role,
          department: employee.department,
          designation: employee.designation,
        }
      : session,
  });
}
