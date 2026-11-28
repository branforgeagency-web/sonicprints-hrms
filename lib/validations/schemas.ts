import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const setupAdminSchema = z.object({
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  department: z.string().trim().min(2),
  designation: z.string().trim().min(2),
});

// Empty string = "not provided" (keep existing password on edit / required on create, checked server-side).
const optionalPassword = z
  .string()
  .refine((v) => v === "" || v.length >= 6, "Password must be at least 6 characters")
  .optional();

export const employeeCreateSchema = z.object({
  // Leave blank to auto-generate the next SP-XXXX code.
  employeeCode: z.string().trim().max(20).optional().default(""),
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  password: optionalPassword,
  phone: z.string().trim().min(6, "Phone number is required"),
  role: z.enum(["admin", "hr", "manager", "employee"]),
  department: z.string().trim().min(2, "Department is required"),
  designation: z.string().trim().min(2, "Designation is required"),
  employmentType: z.enum(["full-time", "part-time", "contract", "intern"]).default("full-time"),
  status: z.enum(["active", "on-leave", "terminated", "resigned"]).default("active"),
  joiningDate: z.string().min(1, "Joining date is required"),
  baseSalary: z.coerce.number().min(0, "Base salary must be >= 0"),
  allowances: z.coerce.number().min(0).default(0),
  bankAccount: z.string().trim().optional().default(""),
  address: z.string().trim().optional().default(""),
  emergencyContact: z.string().trim().optional().default(""),
});

export const employeeUpdateSchema = employeeCreateSchema.partial().extend({
  employeeCode: z.string().trim().min(2, "Employee code is required").max(20).optional(),
});

export const attendanceCheckSchema = z.object({
  action: z.enum(["check-in", "check-out", "manual"]),
  employeeId: z.string().optional(),
  date: z.string().optional(),
  status: z.enum(["present", "absent", "half-day", "late", "remote"]).optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const leaveCreateSchema = z.object({
  leaveType: z.enum(["casual", "sick", "annual", "maternity", "paternity", "unpaid"]),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  reason: z.string().trim().min(5, "Reason must be at least 5 characters").max(1000),
});

export const leaveActionSchema = z.object({
  status: z.enum(["approved", "rejected", "cancelled"]),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const payrollGenerateSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  employeeId: z.string().optional(),
  bonus: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  taxRate: z.coerce.number().min(0).max(50).default(10),
  notes: z.string().trim().max(500).optional(),
});

export const payrollStatusSchema = z.object({
  status: z.enum(["draft", "processed", "paid"]),
  paymentDate: z.string().optional(),
  paymentReference: z.string().trim().optional(),
});

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Client name is required"),
  company: z.string().trim().min(2, "Company name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().min(6, "Phone number is required"),
  address: z.string().trim().optional().default(""),
  gstNumber: z.string().trim().optional().default(""),
  status: z.enum(["active", "inactive", "prospect"]).default("active"),
  notes: z.string().trim().optional().default(""),
});

export const orderItemSchema = z.object({
  description: z.string().trim().min(1, "Item description is required"),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be >= 0"),
});

export const orderSchema = z.object({
  orderNumber: z.string().trim().min(2, "Order number is required"),
  clientId: z.string().min(1, "Client is required"),
  title: z.string().trim().min(2, "Order title is required"),
  printType: z.string().trim().min(2, "Print type is required"),
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(18),
  status: z
    .enum(["pending", "in-production", "quality-check", "completed", "delivered", "cancelled"])
    .default("pending"),
  dueDate: z.string().min(1, "Due date is required"),
  notes: z.string().trim().optional().default(""),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required"),
  code: z.string().trim().min(2, "Project code is required"),
  clientId: z.string().optional().nullable(),
  orderId: z.string().optional().nullable(),
  managerId: z.string().min(1, "Project manager is required"),
  teamMemberIds: z.array(z.string()).default([]),
  status: z.enum(["planning", "active", "on-hold", "completed", "cancelled"]).default("planning"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().optional().nullable(),
  budget: z.coerce.number().min(0).default(0),
  description: z.string().trim().optional().default(""),
});

export const taskSchema = z.object({
  title: z.string().trim().min(2, "Task title is required"),
  description: z.string().trim().optional().default(""),
  projectId: z.string().min(1, "Project is required"),
  assigneeId: z.string().min(1, "Assignee is required"),
  status: z.enum(["todo", "in-progress", "review", "done"]).default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: z.string().optional().nullable(),
  estimatedHours: z.coerce.number().min(0).default(0),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required"),
  category: z.enum([
    "materials",
    "equipment",
    "travel",
    "utilities",
    "marketing",
    "maintenance",
    "other",
  ]),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.string().min(1, "Date is required"),
  projectId: z.string().optional().nullable(),
  // Only receipts uploaded through /api/upload are accepted.
  receiptUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\/api\/files\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(v),
      "Invalid receipt file"
    )
    .optional()
    .default(""),
  notes: z.string().trim().optional().default(""),
});

export const expenseActionSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "reimbursed"]),
});

export const invoiceSchema = z.object({
  invoiceNumber: z.string().trim().min(2, "Invoice number is required"),
  clientId: z.string().min(1, "Client is required"),
  orderId: z.string().optional().nullable(),
  items: z.array(orderItemSchema).min(1, "At least one line item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(18),
  issueDate: z.string().min(1, "Issue date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  status: z.enum(["draft", "sent", "paid", "overdue", "cancelled"]).default("draft"),
  notes: z.string().trim().optional().default(""),
});

export const settingsSchema = z.object({
  companyName: z.string().trim().min(2).default("Sonic Prints"),
  companyEmail: z.string().trim().email().or(z.literal("")).default(""),
  companyPhone: z.string().trim().default(""),
  companyAddress: z.string().trim().default(""),
  gstNumber: z.string().trim().default(""),
  currency: z.string().trim().default("INR"),
  defaultTaxRate: z.coerce.number().min(0).max(100).default(18),
  workingHoursPerDay: z.coerce.number().min(1).max(24).default(8),
  defaultAnnualLeaveDays: z.coerce.number().min(0).max(365).default(20),
});
