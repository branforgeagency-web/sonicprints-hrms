import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Credit balance given to a customer / agent. Matched to sales by customer name
 * (nameKey = upper-case name with single spaces).
 */
export interface ICreditAccount extends Document {
  name: string;
  nameKey: string;
  customerType: string;
  balance: number;
  createdAt: Date;
  updatedAt: Date;
}

const CreditAccountSchema = new Schema<ICreditAccount>(
  {
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true, unique: true },
    customerType: { type: String, default: "", trim: true },
    balance: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const CreditAccount: Model<ICreditAccount> =
  mongoose.models.CreditAccount || mongoose.model<ICreditAccount>("CreditAccount", CreditAccountSchema);

/** Every change to a credit balance. amount is signed: + adds credit, - uses it. */
export interface ICreditTransaction extends Document {
  account: Types.ObjectId;
  type: "added" | "used" | "refunded" | "adjusted";
  amount: number;
  balanceAfter: number;
  sale?: Types.ObjectId | null;
  saleNumber: string;
  note: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const CreditTransactionSchema = new Schema<ICreditTransaction>(
  {
    account: { type: Schema.Types.ObjectId, ref: "CreditAccount", required: true },
    type: { type: String, enum: ["added", "used", "refunded", "adjusted"], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    sale: { type: Schema.Types.ObjectId, ref: "Sale", default: null },
    saleNumber: { type: String, default: "" },
    note: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

CreditTransactionSchema.index({ account: 1, createdAt: -1 });

export const CreditTransaction: Model<ICreditTransaction> =
  mongoose.models.CreditTransaction ||
  mongoose.model<ICreditTransaction>("CreditTransaction", CreditTransactionSchema);
