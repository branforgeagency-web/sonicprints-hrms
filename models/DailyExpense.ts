import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Daily running expense (money paid out, Dr side): transport, courier, repairs, travel allowance, bills…
 * Numbered SP/DE/<FY>/<MON>-<seq>, restarting monthly. Separate from staff expense claims (Expense).
 */
export interface IDailyExpense extends Document {
  expenseNumber: string;
  financialYear: string;
  monthCode: string;
  date: Date;
  head: string;
  particulars: string;
  mode: "cash" | "upi" | "neft";
  amount: number;
  gstType: "gst" | "non-gst";
  gstAmount: number;
  staffName: string;
  forCustomer: string;
  notes: string;
  paidBy: Types.ObjectId;
  paidByName: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DailyExpenseSchema = new Schema<IDailyExpense>(
  {
    expenseNumber: { type: String, required: true, unique: true, trim: true },
    financialYear: { type: String, required: true },
    monthCode: { type: String, required: true },
    date: { type: Date, required: true },
    head: { type: String, default: "Other", trim: true },
    particulars: { type: String, required: true, trim: true },
    mode: { type: String, enum: ["cash", "upi", "neft"], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    gstType: { type: String, enum: ["gst", "non-gst"], default: "non-gst" },
    gstAmount: { type: Number, default: 0, min: 0 },
    staffName: { type: String, default: "", trim: true },
    forCustomer: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
    paidBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    paidByName: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: true }
);

DailyExpenseSchema.index({ date: -1, expenseNumber: -1 });
DailyExpenseSchema.index({ head: 1, date: -1 });

export const DailyExpense: Model<IDailyExpense> =
  mongoose.models.DailyExpense || mongoose.model<IDailyExpense>("DailyExpense", DailyExpenseSchema);
