import { connectDB } from "@/lib/mongodb/connect";
import { Employee, type IEmployee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { Payroll } from "@/models/Payroll";
import { Leave } from "@/models/Leave";
import { Expense } from "@/models/Expense";
import { Task } from "@/models/Task";
import { Project } from "@/models/Project";
import { hashPassword } from "@/lib/auth/session";
import { AppError } from "@/lib/utils/errors";
import { searchRegex } from "@/lib/utils/regex";
import type { z } from "zod";
import type {
  employeeCreateSchema,
  employeeUpdateSchema,
} from "@/lib/validations/schemas";

export type CreateEmployeeInput = z.infer<typeof employeeCreateSchema>;
export type UpdateEmployeeInput = Partial<z.infer<typeof employeeUpdateSchema>>;

export async function listEmployees(filters?: {
  search?: string;
  department?: string;
  role?: string;
  status?: string;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};

  if (filters?.department && filters.department !== "all") {
    query.department = String(filters.department);
  }
  if (filters?.role && filters.role !== "all") {
    query.role = String(filters.role);
  }
  if (filters?.status && filters.status !== "all") {
    query.status = String(filters.status);
  }
  if (filters?.search && filters.search.trim()) {
    const regex = searchRegex(filters.search);
    query.$or = [
      { name: regex },
      { email: regex },
      { employeeCode: regex },
      { designation: regex },
    ];
  }

  return Employee.find(query).sort({ createdAt: -1 }).lean();
}

export async function getEmployeeById(id: string) {
  await connectDB();
  return Employee.findById(id).lean();
}

/** Next free SP-XXXX code, based on the highest existing number. */
export async function generateNextEmployeeCode(): Promise<string> {
  await connectDB();
  const codes = await Employee.find({ employeeCode: /^SP-\d+$/ })
    .select("employeeCode")
    .lean();
  const max = codes.reduce((acc, e) => {
    const n = Number(e.employeeCode.slice(3));
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `SP-${String(max + 1).padStart(4, "0")}`;
}

export async function createEmployee(
  input: CreateEmployeeInput
): Promise<IEmployee> {
  await connectDB();
  if (!input.password) {
    throw new AppError("Initial password is required (minimum 6 characters).");
  }
  const passwordHash = await hashPassword(input.password);
  const employeeCode = input.employeeCode?.trim() || (await generateNextEmployeeCode());

  const employee = await Employee.create({
    employeeCode,
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    phone: input.phone,
    role: input.role,
    department: input.department,
    designation: input.designation,
    employmentType: input.employmentType,
    status: input.status,
    joiningDate: new Date(input.joiningDate),
    baseSalary: input.baseSalary,
    allowances: input.allowances ?? 0,
    bankAccount: input.bankAccount ?? "",
    address: input.address ?? "",
    emergencyContact: input.emergencyContact ?? "",
  });

  return employee;
}

export async function updateEmployee(id: string, input: UpdateEmployeeInput) {
  await connectDB();
  const updateData: Record<string, unknown> = { ...input };
  delete updateData.password;

  if (input.password) {
    updateData.passwordHash = await hashPassword(input.password);
  }
  if (input.joiningDate) {
    updateData.joiningDate = new Date(input.joiningDate);
  }
  if (input.email) {
    updateData.email = input.email.toLowerCase();
  }

  return Employee.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  }).lean();
}

/**
 * Hard delete is only allowed for employees with no history. Otherwise payroll,
 * attendance etc. would be orphaned — mark them "terminated"/"resigned" instead.
 */
export async function deleteEmployee(id: string) {
  await connectDB();
  const [payroll, attendance, leave, expense, task, project] = await Promise.all([
    Payroll.exists({ employee: id }),
    Attendance.exists({ employee: id }),
    Leave.exists({ employee: id }),
    Expense.exists({ submittedBy: id }),
    Task.exists({ $or: [{ assignee: id }, { assignedBy: id }] }),
    Project.exists({ $or: [{ manager: id }, { teamMembers: id }] }),
  ]);
  if (payroll || attendance || leave || expense || task || project) {
    throw new AppError(
      "This employee has attendance, payroll, leave, expense or project history. Set their status to Terminated or Resigned instead of deleting.",
      409
    );
  }
  return Employee.findByIdAndDelete(id).lean();
}
