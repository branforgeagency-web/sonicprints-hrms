import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IPayroll extends Document {
  employee: Types.ObjectId;
  month: number;
  year: number;
  baseSalary: number;
  allowances: number;
  bonus: number;
  deductions: number;
  taxAmount: number;
  netSalary: number;
  workingDays: number;
  presentDays: number;
  lopDays: number;
  lopAmount: number;
  status: "draft" | "processed" | "paid";
  paymentDate?: Date;
  paymentReference: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const PayrollSchema = new Schema<IPayroll>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2020 },
    baseSalary: { type: Number, required: true, min: 0 },
    allowances: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },
    workingDays: { type: Number, default: 22, min: 0 },
    presentDays: { type: Number, default: 0, min: 0 },
    lopDays: { type: Number, default: 0, min: 0 },
    lopAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["draft", "processed", "paid"],
      default: "draft",
    },
    paymentDate: { type: Date },
    paymentReference: { type: String, default: "" },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

PayrollSchema.index({ employee: 1, month: 1, year: 1 }, { unique: true });
PayrollSchema.index({ year: -1, month: -1 });

export const Payroll: Model<IPayroll> =
  mongoose.models.Payroll || mongoose.model<IPayroll>("Payroll", PayrollSchema);
