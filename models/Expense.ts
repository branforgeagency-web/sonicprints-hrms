import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IExpense extends Document {
  title: string;
  category: string;
  amount: number;
  date: Date;
  submittedBy: Types.ObjectId;
  receiptUrl: string;
  status: "pending" | "approved" | "rejected" | "reimbursed";
  approvedBy?: Types.ObjectId;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true }, // from the "expense-category" list
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    receiptUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "reimbursed"],
      default: "pending",
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "Employee" },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

ExpenseSchema.index({ submittedBy: 1, status: 1 });
ExpenseSchema.index({ date: -1 });

export const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>("Expense", ExpenseSchema);
