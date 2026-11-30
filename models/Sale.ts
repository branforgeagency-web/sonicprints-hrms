import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * One line of the Daily Sales Report (one product sold to one customer).
 * total = (subTotal + designingCharges + cuttingCharges) + GST
 * balance = total - (cash + upi + neft + credit)
 */
export interface ISale extends Document {
  saleNumber: string; // e.g. SP/S/26-27/010
  financialYear: string; // e.g. 26-27
  date: Date;
  staff: Types.ObjectId;
  staffName: string;
  customerType: string;
  customerName: string;
  product: string;
  uom: string;
  qty: number;
  rate: number;
  subTotal: number;
  designingCharges: number;
  cuttingCharges: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  cash: number;
  upi: number;
  neft: number;
  /** Paid from the customer's credit balance. */
  credit: number;
  paid: number;
  balance: number;
  /** Stock item used for this sale (optional) and total quantity taken from stock. */
  stockItem?: Types.ObjectId | null;
  stockItemName: string;
  stockUnit: string;
  stockQty: number;
  remarks: string;
  paymentDate?: Date | null;
  notes: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const money = { type: Number, default: 0, min: 0 };

const SaleSchema = new Schema<ISale>(
  {
    saleNumber: { type: String, required: true, unique: true, trim: true },
    financialYear: { type: String, required: true },
    date: { type: Date, required: true },
    staff: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    staffName: { type: String, required: true, trim: true },
    customerType: { type: String, default: "", trim: true },
    customerName: { type: String, required: true, trim: true },
    product: { type: String, required: true, trim: true },
    uom: { type: String, default: "NOS", trim: true },
    qty: { type: Number, required: true, min: 0 },
    rate: money,
    subTotal: money,
    designingCharges: money,
    cuttingCharges: money,
    gstRate: { type: Number, default: 0, min: 0, max: 28 },
    gstAmount: money,
    total: money,
    cash: money,
    upi: money,
    neft: money,
    credit: money,
    paid: money,
    balance: { type: Number, default: 0 },
    stockItem: { type: Schema.Types.ObjectId, ref: "StockItem", default: null },
    stockItemName: { type: String, default: "" },
    stockUnit: { type: String, default: "" },
    stockQty: { type: Number, default: 0, min: 0 },
    remarks: { type: String, default: "", trim: true },
    paymentDate: { type: Date, default: null },
    notes: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true }
);

SaleSchema.index({ date: -1, createdAt: -1 });
SaleSchema.index({ staff: 1, date: -1 });
SaleSchema.index({ customerName: 1 });
SaleSchema.index({ balance: 1 });

export const Sale: Model<ISale> = mongoose.models.Sale || mongoose.model<ISale>("Sale", SaleSchema);
