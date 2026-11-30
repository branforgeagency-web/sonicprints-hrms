import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { IOrderItem } from "@/models/Order";

export interface IInvoice extends Document {
  invoiceNumber: string;
  invoiceType: "with-gst" | "without-gst";
  client: Types.ObjectId;
  order?: Types.ObjectId | null;
  items: IOrderItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  issueDate: Date;
  dueDate: Date;
  paidDate?: Date;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  notes: string;
  /** Staff member who created it; null for bills made in the separate Without-GST area. */
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceItemSchema = new Schema<IOrderItem>(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const InvoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    invoiceType: {
      type: String,
      enum: ["with-gst", "without-gst"],
      default: "with-gst",
    },
    client: { type: Schema.Types.ObjectId, ref: "Client", required: true },
    order: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    items: { type: [InvoiceItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 18, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    paidDate: { type: Date },
    status: {
      type: String,
      enum: ["draft", "sent", "paid", "overdue", "cancelled"],
      default: "draft",
    },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true }
);

InvoiceSchema.index({ client: 1, status: 1 });
InvoiceSchema.index({ issueDate: -1 });

export const Invoice: Model<IInvoice> =
  mongoose.models.Invoice || mongoose.model<IInvoice>("Invoice", InvoiceSchema);
