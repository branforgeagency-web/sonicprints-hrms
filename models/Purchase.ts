import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Daily purchase (money paid out, Dr side). Numbered SP/DPUR/<FY>/<MON>-<seq>, restarting monthly.
 * Material purchases can add stock (stockLines), recorded as stock purchases.
 */
export interface IPurchase extends Document {
  purchaseNumber: string;
  financialYear: string;
  monthCode: string;
  date: Date;
  supplierName: string;
  supplier?: Types.ObjectId | null;
  particulars: string;
  mode: "cash" | "upi" | "neft";
  amount: number;
  gstType: "inclusive" | "exclusive";
  gstAmount: number;
  billNumber: string;
  forCustomer: string;
  remark: string;
  stockLines: Array<{ item: Types.ObjectId; itemName: string; unit: string; qty: number; unitCost: number }>;
  paidBy: Types.ObjectId;
  paidByName: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseSchema = new Schema<IPurchase>(
  {
    purchaseNumber: { type: String, required: true, unique: true, trim: true },
    financialYear: { type: String, required: true },
    monthCode: { type: String, required: true },
    date: { type: Date, required: true },
    supplierName: { type: String, default: "", trim: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", default: null },
    particulars: { type: String, required: true, trim: true },
    mode: { type: String, enum: ["cash", "upi", "neft"], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    gstType: { type: String, enum: ["inclusive", "exclusive"], default: "exclusive" },
    gstAmount: { type: Number, default: 0, min: 0 },
    billNumber: { type: String, default: "", trim: true },
    forCustomer: { type: String, default: "", trim: true },
    remark: { type: String, default: "", trim: true },
    stockLines: {
      type: [
        new Schema(
          {
            item: { type: Schema.Types.ObjectId, ref: "StockItem", required: true },
            itemName: { type: String, required: true },
            unit: { type: String, default: "" },
            qty: { type: Number, required: true, min: 0 },
            unitCost: { type: Number, default: 0, min: 0 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    paidBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    paidByName: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: true }
);

PurchaseSchema.index({ date: -1, purchaseNumber: -1 });
PurchaseSchema.index({ supplierName: 1 });

export const Purchase: Model<IPurchase> =
  mongoose.models.Purchase || mongoose.model<IPurchase>("Purchase", PurchaseSchema);
