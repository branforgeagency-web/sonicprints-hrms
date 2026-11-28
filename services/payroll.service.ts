import { connectDB } from "@/lib/mongodb/connect";
import { Payroll } from "@/models/Payroll";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { Leave } from "@/models/Leave";
import { AppError } from "@/lib/utils/errors";
import { countWorkingDays } from "@/lib/utils/dates";
import mongoose from "mongoose";

export async function listPayrolls(filters?: {
  employeeId?: string;
  month?: number;
  year?: number;
  status?: string;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};

  if (filters?.employeeId && mongoose.isValidObjectId(filters.employeeId)) {
    query.employee = filters.employeeId;
  }
  if (filters?.month) query.month = filters.month;
  if (filters?.year) query.year = filters.year;
  if (filters?.status && filters.status !== "all") query.status = String(filters.status);

  return Payroll.find(query)
    .populate("employee", "name employeeCode department designation email bankAccount")
    .sort({ year: -1, month: -1, createdAt: -1 })
    .lean();
}

/**
 * Generates (or regenerates) DRAFT payroll for a month.
 * - Includes active and on-leave employees.
 * - Working days = days in the month minus weekly offs.
 * - Loss of Pay (LOP) = approved *unpaid* leave days in the month, deducted pro-rata.
 * - Payroll already marked processed/paid is never overwritten (reported as skipped).
 */
export async function generatePayroll(input: {
  month: number;
  year: number;
  employeeId?: string;
  bonus?: number;
  deductions?: number;
  taxRate?: number;
  notes?: string;
}) {
  await connectDB();
  const empFilter: Record<string, unknown> = { status: { $in: ["active", "on-leave"] } };
  if (input.employeeId) {
    if (!mongoose.isValidObjectId(input.employeeId)) {
      throw new AppError("Invalid employee selected.");
    }
    empFilter._id = input.employeeId;
  }

  const employees = await Employee.find(empFilter).lean();
  if (employees.length === 0) {
    throw new AppError("No active employees found for payroll generation.");
  }

  const monthStart = new Date(Date.UTC(input.year, input.month - 1, 1));
  const monthEnd = new Date(Date.UTC(input.year, input.month, 0)); // last day, UTC midnight
  const workingDays = countWorkingDays(monthStart, monthEnd);
  const taxRate = input.taxRate ?? 10;
  const bonus = input.bonus ?? 0;
  const extraDeductions = input.deductions ?? 0;

  const results = [];
  const skipped: Array<{ employee: string; status: string }> = [];

  for (const emp of employees) {
    const existing = await Payroll.findOne({
      employee: emp._id,
      month: input.month,
      year: input.year,
    })
      .select("status")
      .lean();
    if (existing && existing.status !== "draft") {
      skipped.push({ employee: emp.name, status: existing.status });
      continue;
    }

    const attendance = await Attendance.find({
      employee: emp._id,
      date: { $gte: monthStart, $lte: monthEnd },
      status: { $in: ["present", "late", "remote", "half-day"] },
    })
      .select("status")
      .lean();
    const presentDays = attendance.reduce(
      (acc, a) => acc + (a.status === "half-day" ? 0.5 : 1),
      0
    );

    const unpaidLeaves = await Leave.find({
      employee: emp._id,
      leaveType: "unpaid",
      status: "approved",
      startDate: { $lte: monthEnd },
      endDate: { $gte: monthStart },
    })
      .select("startDate endDate")
      .lean();
    const lopDays = Math.min(
      workingDays,
      unpaidLeaves.reduce((acc, l) => {
        const from = l.startDate > monthStart ? l.startDate : monthStart;
        const to = l.endDate < monthEnd ? l.endDate : monthEnd;
        return acc + countWorkingDays(from, to);
      }, 0)
    );

    const baseSalary = emp.baseSalary || 0;
    const allowances = emp.allowances || 0;
    const monthlyFixed = baseSalary + allowances;
    const lopAmount = workingDays > 0 ? Math.round((monthlyFixed / workingDays) * lopDays) : 0;
    const gross = monthlyFixed + bonus;
    const taxable = Math.max(0, gross - lopAmount);
    const taxAmount = Math.round((taxable * taxRate) / 100);
    const totalDeductions = extraDeductions + lopAmount;
    const netSalary = Math.max(0, gross - taxAmount - totalDeductions);

    const record = await Payroll.findOneAndUpdate(
      { employee: emp._id, month: input.month, year: input.year },
      {
        employee: emp._id,
        month: input.month,
        year: input.year,
        baseSalary,
        allowances,
        bonus,
        deductions: totalDeductions,
        taxAmount,
        netSalary,
        workingDays,
        presentDays,
        lopDays,
        lopAmount,
        status: "draft",
        notes: input.notes ?? "",
      },
      { upsert: true, new: true, runValidators: true }
    )
      .populate("employee", "name employeeCode department designation email")
      .lean();

    results.push(record);
  }

  if (results.length === 0 && skipped.length > 0) {
    throw new AppError(
      "Payroll for this month is already processed or paid for the selected employee(s). Nothing was changed."
    );
  }

  return { payrolls: results, skipped };
}

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ["processed", "paid"],
  processed: ["draft", "paid"],
  paid: [],
};

export async function updatePayrollStatus(
  id: string,
  status: "draft" | "processed" | "paid",
  paymentDate?: string,
  paymentReference?: string
) {
  await connectDB();
  const existing = await Payroll.findById(id).select("status").lean();
  if (!existing) return null;
  if (existing.status === status) {
    throw new AppError(`Payroll is already ${status}.`);
  }
  if (!ALLOWED_TRANSITIONS[existing.status]?.includes(status)) {
    throw new AppError(`A ${existing.status} payroll cannot be changed to ${status}.`);
  }

  const update: Record<string, unknown> = { status };
  if (status === "paid") {
    update.paymentDate = paymentDate ? new Date(paymentDate) : new Date();
    if (paymentReference) update.paymentReference = paymentReference;
  }

  return Payroll.findByIdAndUpdate(id, update, { new: true })
    .populate("employee", "name employeeCode department designation email")
    .lean();
}
