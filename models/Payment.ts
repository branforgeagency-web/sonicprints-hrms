import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export const PAYMENT_MODES = ["cash", "upi", "neft"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];
export const PAYMENT_CATEGORIES = ["customer", "opening", "other"] as const;
export type PaymentCategory = (typeof PAYMENT_CATEGORIES)[number];

/**
 * Money received (cash book, Cr side). Numbered SP/P/<FY>/<MON>-<seq>, restarting each month.
 * A customer payment can be applied to unpaid Daily Sales (allocations) and any extra kept as credit.
 */
export interface IPayment extends Document {
  paymentNumber: string;
  financialYear: string;
  monthCode: string;
  date: Date;
  category: PaymentCategory;
  customerName: string;
  customerType: string;
  particulars: string;
  mode: PaymentMode;
  amount: number;
  /** Months the payment is for, as "YYYY-MM" (e.g. a September settlement paid in October). */
  invoiceMonths: string[];
  reference: string;
  allocations: Array<{ sale: Types.ObjectId; saleNumber: string; amount: number }>;
  creditAdded: number;
  notes: string;
  receivedBy: Types.ObjectId;
  receivedByName: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    paymentNumber: { type: String, required: true, unique: true, trim: true },
    financialYear: { type: String, required: true },
    monthCode: { type: String, required: true },
    date: { type: Date, required: true },
    category: { type: String, enum: PAYMENT_CATEGORIES, default: "customer" },
    customerName: { type: String, default: "", trim: true },
    customerType: { type: String, default: "", trim: true },
    particulars: { type: String, required: true, trim: true },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    invoiceMonths: { type: [String], default: [] },
    reference: { type: String, default: "", trim: true },
    allocations: {
      type: [
        new Schema(
          {
            sale: { type: Schema.Types.ObjectId, ref: "Sale", required: true },
            saleNumber: { type: String, required: true },
            amount: { type: Number, required: true, min: 0 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    creditAdded: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "", trim: true },
    receivedBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    receivedByName: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: true }
);

PaymentSchema.index({ date: -1, paymentNumber: -1 });
PaymentSchema.index({ customerName: 1 });
PaymentSchema.index({ "allocations.sale": 1 });

export const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", PaymentSchema);
