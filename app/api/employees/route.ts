import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { employeeCreateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { createEmployee, listEmployees } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    const session = await requireSection("employees");
    const { searchParams } = new URL(request.url);
    const employees = await listEmployees({
      search: searchParams.get("search") || undefined,
      department: searchParams.get("department") || undefined,
      role: searchParams.get("role") || undefined,
      status: searchParams.get("status") || undefined,
    });
    const sanitized =
      session.role === "admin"
        ? employees
        : employees.map(({ baseSalary: _b, allowances: _a, bankAccount: _bk, ...rest }) => rest);
    return NextResponse.json({ employees: sanitized });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRoles(["admin", "hr"]);
    const body = await request.json();
    const input = employeeCreateSchema.parse(body);

    if (session.role !== "admin" && (input.role === "admin" || input.role === "hr")) {
      return NextResponse.json(
        { error: "Only an Admin can create Admin or HR accounts." },
        { status: 403 }
      );
    }

    const created = await createEmployee(input);
    const safeEmployee = created.toObject();
    delete (safeEmployee as { passwordHash?: string }).passwordHash;
    return NextResponse.json({ employee: safeEmployee }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
