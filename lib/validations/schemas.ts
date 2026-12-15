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
  // Value from the "employment-type" Dropdown List (checked on the server).
  employmentType: z.string().trim().min(1).max(60).default("full-time"),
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
  // Value from the "leave-type" Dropdown List (checked on the server).
  leaveType: z.string().trim().min(1, "Choose a leave type").max(60),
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

export const expenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required"),
  // Value from the "expense-category" Dropdown List (checked on the server).
  category: z.string().trim().min(1, "Choose a category").max(60),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.string().min(1, "Date is required"),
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
  invoiceType: z.enum(["with-gst", "without-gst"]).default("with-gst"),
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

// ---------------------------------------------------------------------------
// Stock management
// ---------------------------------------------------------------------------

// Category and unit lists are user-editable (StockOption) and checked against the database in the service.
const optionValue = (label: string) =>
  z.string().trim().toLowerCase().min(1, `${label} is required`).max(40, `${label} is too long`);

const qty = z.coerce
  .number()
  .finite("Quantity must be a number")
  .refine((v) => Math.abs(v) <= 10_000_000, "Quantity is too large");

export const stockItemSchema = z.object({
  // Leave blank to auto-generate (e.g. PAP-0001).
  sku: z.string().trim().max(30).optional().default(""),
  name: z.string().trim().min(2, "Item name is required").max(120),
  category: optionValue("Category"),
  unit: optionValue("Unit"),
  reorderLevel: z.coerce.number().min(0, "Reorder level must be 0 or more").default(0),
  location: z.string().trim().max(100).optional().default(""),
  preferredSupplierId: z.string().optional().nullable(),
  notes: z.string().trim().max(1000).optional().default(""),
  isActive: z.boolean().optional().default(true),
  // Only used when creating an item.
  openingQty: z.coerce.number().min(0, "Opening quantity must be 0 or more").optional().default(0),
  openingUnitCost: z.coerce.number().min(0, "Cost must be 0 or more").optional().default(0),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Supplier name is required").max(120),
  contactPerson: z.string().trim().max(100).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().email("Valid email is required").or(z.literal("")).optional().default(""),
  gstNumber: z.string().trim().max(20).optional().default(""),
  address: z.string().trim().max(500).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  isActive: z.boolean().optional().default(true),
});

const movementBase = {
  itemId: z.string().min(1, "Select a stock item"),
  date: z.string().optional(),
  notes: z.string().trim().max(500).optional().default(""),
};

export const stockMovementSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("purchase"),
    ...movementBase,
    quantity: qty.refine((v) => v > 0, "Quantity must be greater than 0"),
    unitCost: z.coerce.number().min(0, "Unit cost must be 0 or more"),
    supplierId: z.string().optional().nullable(),
    billNumber: z.string().trim().max(50).optional().default(""),
  }),
  z.object({
    type: z.literal("issue"),
    ...movementBase,
    quantity: qty.refine((v) => v > 0, "Quantity must be greater than 0"),
    orderId: z.string().min(1, "Select the order this material is used for"),
  }),
  z.object({
    type: z.literal("return"),
    ...movementBase,
    quantity: qty.refine((v) => v > 0, "Quantity must be greater than 0"),
    orderId: z.string().min(1, "Select the order the material is returned from"),
  }),
  z.object({
    type: z.literal("adjustment"),
    ...movementBase,
    // Signed: positive adds stock, negative removes it.
    quantity: qty.refine((v) => v !== 0, "Adjustment quantity cannot be 0"),
    reason: z.enum(["damage", "wastage", "count-correction", "opening-stock", "other"]),
    notes: z.string().trim().min(3, "Please explain the adjustment").max(500),
  }),
]);

export type StockMovementInput = z.infer<typeof stockMovementSchema>;

export const stockRegisterCellSchema = z.object({
  itemId: z.string().min(1, "Select a stock item"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  kind: z.enum(["used", "waste", "purchased"]),
  value: z.coerce
    .number()
    .finite("Enter a number")
    .min(0, "Value cannot be negative")
    .max(10_000_000, "Quantity is too large"),
  unitCost: z.coerce.number().min(0, "Cost must be 0 or more").optional().nullable(),
});

export type StockRegisterCellInput = z.infer<typeof stockRegisterCellSchema>;

export const stockOptionSchema = z.object({
  kind: z.enum(["category", "unit"]),
  label: z
    .string()
    .trim()
    .min(1, "Enter a name")
    .max(40, "Keep it under 40 characters")
    .regex(/^[\p{L}\p{M}\p{N} .\-\/&()+]+$/u, "Use letters, numbers, spaces and . - / & ( ) + only"),
});

/** A bill in the separate Without-GST desk (never taxed). */
export const nonGstBillSchema = z.object({
  invoiceNumber: z.string().trim().min(2, "Bill number is required").max(40),
  clientId: z.string().min(1, "Select a client"),
  items: z.array(orderItemSchema).min(1, "Add at least one line item"),
  issueDate: z.string().min(1, "Issue date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  status: z.enum(["draft", "sent", "paid", "overdue", "cancelled"]).default("sent"),
  notes: z.string().trim().max(1000).optional().default(""),
});

// ---------------------------------------------------------------------------
// Daily Sales Report
// ---------------------------------------------------------------------------
const amount = z.coerce.number().finite("Enter a number").min(0, "Cannot be negative").max(100_000_000);

export const saleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  customerType: z.string().trim().max(40).optional().default(""),
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  product: z.string().trim().min(1, "Product is required").max(160),
  uom: z.string().trim().max(20).optional().default("NOS"),
  qty: amount.refine((v) => v > 0, "Quantity must be more than 0"),
  rate: amount,
  designingCharges: amount.optional().default(0),
  cuttingCharges: amount.optional().default(0),
  gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), "GST must be 0, 5, 12, 18 or 28%").default(0),
  cash: amount.optional().default(0),
  upi: amount.optional().default(0),
  neft: amount.optional().default(0),
  /** Amount taken from the customer's credit balance. */
  credit: amount.optional().default(0),
  /** Stock item to deduct (optional) and the total quantity used from stock. */
  stockItemId: z.string().optional().nullable().or(z.literal("")),
  stockQty: amount.optional().default(0),
  remarks: z.string().trim().max(200).optional().default(""),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().default(""),
  /** Admin/manager only: record the sale under another staff member. */
  staffId: z.string().optional().nullable(),
});

export type SaleInput = z.infer<typeof saleSchema>;

export const creditAdjustSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  customerType: z.string().trim().max(40).optional().default(""),
  amount: z.coerce.number().finite().refine((v) => v !== 0, "Amount cannot be 0").refine((v) => Math.abs(v) <= 10_000_000, "Amount is too large"),
  note: z.string().trim().min(2, "Add a short note").max(300),
});

// ---------------------------------------------------------------------------
// Payments received
// ---------------------------------------------------------------------------
const ym = z.string().regex(/^\d{4}-\d{2}$/, "Invoice month must be YYYY-MM");

export const paymentSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  category: z.enum(["customer", "opening", "other"]).default("customer"),
  customerName: z.string().trim().max(120).optional().default(""),
  customerType: z.string().trim().max(40).optional().default(""),
  particulars: z.string().trim().min(2, "Particulars are required").max(500),
  mode: z.enum(["cash", "upi", "neft"]),
  amount: z.coerce.number().finite().min(0.01, "Amount must be more than 0").max(100_000_000),
  invoiceMonths: z.array(ym).max(12).optional().default([]),
  reference: z.string().trim().max(80).optional().default(""),
  /** Apply to unpaid Daily Sales of this customer. */
  allocations: z
    .array(z.object({ saleId: z.string().min(1), amount: z.coerce.number().finite().min(0.01) }))
    .max(200)
    .optional()
    .default([]),
  /** Keep the part not applied to sales as customer credit (advance). */
  keepRestAsCredit: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000).optional().default(""),
  staffId: z.string().optional().nullable(),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

/** After saving, only descriptive fields can change; delete and re-enter to change money. */
export const paymentUpdateSchema = z.object({
  particulars: z.string().trim().min(2).max(500).optional(),
  invoiceMonths: z.array(ym).max(12).optional(),
  reference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
  customerType: z.string().trim().max(40).optional(),
});

// ---------------------------------------------------------------------------
// Daily purchases
// ---------------------------------------------------------------------------
export const purchaseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  supplierName: z.string().trim().max(120).optional().default(""),
  particulars: z.string().trim().min(2, "Particulars are required").max(500),
  mode: z.enum(["cash", "upi", "neft"]),
  amount: z.coerce.number().finite().min(0.01, "Amount must be more than 0").max(100_000_000),
  gstType: z.enum(["inclusive", "exclusive"]).default("exclusive"),
  gstAmount: z.coerce.number().finite().min(0).max(100_000_000).optional().default(0),
  billNumber: z.string().trim().max(60).optional().default(""),
  forCustomer: z.string().trim().max(120).optional().default(""),
  remark: z.string().trim().max(300).optional().default(""),
  stockLines: z
    .array(
      z.object({
        itemId: z.string().min(1, "Pick a stock item"),
        qty: z.coerce.number().finite().min(0.001, "Quantity must be more than 0").max(10_000_000),
        unitCost: z.coerce.number().finite().min(0).max(10_000_000),
      })
    )
    .max(50)
    .optional()
    .default([]),
  staffId: z.string().optional().nullable(),
});
export type PurchaseInput = z.infer<typeof purchaseSchema>;

export const purchaseUpdateSchema = z.object({
  particulars: z.string().trim().min(2).max(500).optional(),
  supplierName: z.string().trim().max(120).optional(),
  gstType: z.enum(["inclusive", "exclusive"]).optional(),
  gstAmount: z.coerce.number().finite().min(0).max(100_000_000).optional(),
  billNumber: z.string().trim().max(60).optional(),
  forCustomer: z.string().trim().max(120).optional(),
  remark: z.string().trim().max(300).optional(),
});

// ---------------------------------------------------------------------------
// Daily expenses
// ---------------------------------------------------------------------------
export const dailyExpenseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  head: z.string().trim().min(1, "Choose an expense head").max(40),
  particulars: z.string().trim().min(2, "Particulars are required").max(500),
  mode: z.enum(["cash", "upi", "neft"]),
  amount: z.coerce.number().finite().min(0.01, "Amount must be more than 0").max(100_000_000),
  gstType: z.enum(["gst", "non-gst"]).default("non-gst"),
  gstAmount: z.coerce.number().finite().min(0).max(100_000_000).optional().default(0),
  staffName: z.string().trim().max(80).optional().default(""),
  forCustomer: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
  staffId: z.string().optional().nullable(),
});
export type DailyExpenseInput = z.infer<typeof dailyExpenseSchema>;

/** Everything except money and date can be corrected; delete and re-enter for those. */
export const dailyExpenseUpdateSchema = z.object({
  head: z.string().trim().min(1).max(40).optional(),
  particulars: z.string().trim().min(2).max(500).optional(),
  gstType: z.enum(["gst", "non-gst"]).optional(),
  gstAmount: z.coerce.number().finite().min(0).max(100_000_000).optional(),
  staffName: z.string().trim().max(80).optional(),
  forCustomer: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

// ---------------------------------------------------------------------------
// Daily cash denomination count
// ---------------------------------------------------------------------------
const pieceCount = z.coerce.number().int("Whole numbers only").min(0, "Cannot be negative").max(100_000);
export const cashCountSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  notes: z.object({ "500": pieceCount, "200": pieceCount, "100": pieceCount, "50": pieceCount, "20": pieceCount, "10": pieceCount }),
  coins: z.object({ "10": pieceCount, "5": pieceCount, "2": pieceCount, "1": pieceCount }),
  remarks: z.string().trim().max(300).optional().default(""),
});
export type CashCountInput = z.infer<typeof cashCountSchema>;

// ---------------------------------------------------------------------------
// Products / rate list
// ---------------------------------------------------------------------------
const rateField = z.coerce.number().finite("Enter a number").min(0, "Cannot be negative").max(10_000_000);
export const productSchema = z.object({
  code: z.string().trim().max(20).optional().default(""),
  machine: z.string().trim().max(60).optional().default(""),
  name: z.string().trim().min(2, "Product name is required").max(160),
  uom: z.string().trim().min(1).max(20).optional().default("NOS"),
  agentRate: rateField.optional().default(0),
  regularRate: rateField.optional().default(0),
  tfRate: rateField.optional().default(0),
  customerRate: rateField.optional().default(0),
  stockItemId: z.string().optional().nullable().or(z.literal("")),
  stockPerUnit: z.coerce.number().finite().min(0).max(100_000).optional().default(0),
  isActive: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().default(""),
});
export type ProductInput = z.infer<typeof productSchema>;
