import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { loginSchema } from "@/lib/validations/schemas";
import {
  verifyPassword,
  signSessionToken,
  setSessionCookie,
} from "@/lib/auth/session";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import { handleApiError } from "@/lib/utils/api-response";
import { isRateLimited, resetRateLimit } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const limitKey = `login:${email.toLowerCase()}:${ip}`;
    if (isRateLimited(limitKey, 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many failed attempts. Please try again in 15 minutes." },
        { status: 429 }
      );
    }

    await connectDB();
    const employee = await Employee.findOne({ email: email.toLowerCase() })
      .select("+passwordHash")
      .lean();

    if (!employee) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const isValid = await verifyPassword(password, employee.passwordHash);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (employee.status === "terminated" || employee.status === "resigned") {
      return NextResponse.json(
        { error: "This account is inactive. Contact HR or Admin." },
        { status: 403 }
      );
    }

    resetRateLimit(limitKey);

    const token = await signSessionToken({
      userId: String(employee._id),
      employeeId: String(employee._id),
      email: employee.email,
      name: employee.name,
      role: employee.role,
      department: employee.department,
    });

    await setSessionCookie(token);

    return NextResponse.json({
      user: {
        id: String(employee._id),
        employeeCode: employee.employeeCode,
        name: employee.name,
        email: employee.email,
        role: employee.role,
        department: employee.department,
      },
      redirectTo: getDefaultDashboardPath(employee.role),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
