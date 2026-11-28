import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { employeeUpdateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import {
  deleteEmployee,
  getEmployeeById,
  updateEmployee,
} from "@/services/employee.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const isSelf = session.employeeId === id;

    if (session.role === "employee" && !isSelf) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const employee = await getEmployeeById(id);
    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    // Salary and bank details are visible only to Admin or the employee themself.
    if (session.role !== "admin" && !isSelf) {
      const { baseSalary: _b, allowances: _a, bankAccount: _bk, ...rest } = employee;
      return NextResponse.json({ employee: rest });
    }
    return NextResponse.json({ employee });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["admin", "hr"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(employeeUpdateSchema.parse(body), body);
    if (input.password === "") delete input.password;

    const target = await getEmployeeById(id);
    if (!target) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const isSelf = session.employeeId === id;

    if (session.role === "hr") {
      // HR cannot touch Admin accounts or other HR accounts, nor grant Admin/HR roles.
      if (target.role === "admin" || (target.role === "hr" && !isSelf)) {
        return NextResponse.json(
          { error: "Only an Admin can edit Admin or HR accounts." },
          { status: 403 }
        );
      }
      if (input.role && input.role !== target.role && (input.role === "admin" || input.role === "hr")) {
        return NextResponse.json(
          { error: "Only an Admin can assign Admin or HR roles." },
          { status: 403 }
        );
      }
      // HR cannot see compensation, so they cannot change it either.
      delete input.baseSalary;
      delete input.allowances;
      delete input.bankAccount;
    }

    // Nobody can change their own role or deactivate themselves (prevents lock-out).
    if (isSelf) {
      if (input.role && input.role !== target.role) {
        return NextResponse.json(
          { error: "You cannot change your own role." },
          { status: 400 }
        );
      }
      if (input.status && input.status !== target.status && input.status !== "active" && input.status !== "on-leave") {
        return NextResponse.json(
          { error: "You cannot deactivate your own account." },
          { status: 400 }
        );
      }
    }

    const updated = await updateEmployee(id, input);
    if (!updated) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }
    if (session.role !== "admin") {
      const { baseSalary: _b, allowances: _a, bankAccount: _bk, ...rest } = updated;
      return NextResponse.json({ employee: rest });
    }
    return NextResponse.json({ employee: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["admin"]);
    const { id } = await context.params;
    if (session.employeeId === id) {
      return NextResponse.json(
        { error: "Cannot delete your own active account" },
        { status: 400 }
      );
    }
    const deleted = await deleteEmployee(id);
    if (!deleted) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
