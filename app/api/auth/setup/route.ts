import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { setupAdminSchema } from "@/lib/validations/schemas";
import {
  hashPassword,
  signSessionToken,
  setSessionCookie,
} from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  try {
    await connectDB();
    const existingCount = await Employee.countDocuments();
    if (existingCount > 0) {
      return NextResponse.json(
        { error: "Initial setup has already been completed." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const input = setupAdminSchema.parse(body);
    const passwordHash = await hashPassword(input.password);

    const admin = await Employee.create({
      employeeCode: "SP-0001",
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash,
      phone: "",
      role: "admin",
      department: input.department,
      designation: input.designation,
      employmentType: "full-time",
      status: "active",
      joiningDate: new Date(),
      baseSalary: 0,
      allowances: 0,
    });

    const token = await signSessionToken({
      userId: String(admin._id),
      employeeId: String(admin._id),
      email: admin.email,
      name: admin.name,
      role: "admin",
      department: admin.department,
    });

    await setSessionCookie(token);

    return NextResponse.json(
      {
        user: {
          id: String(admin._id),
          name: admin.name,
          email: admin.email,
          role: admin.role,
        },
        redirectTo: "/dashboard/admin",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
