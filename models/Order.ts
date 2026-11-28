import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IOrderItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface IOrder extends Document {
  orderNumber: string;
  client: Types.ObjectId;
  title: string;
  printType: string;
  items: IOrderItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  status:
    | "pending"
    | "in-production"
    | "quality-check"
    | "completed"
    | "delivered"
    | "cancelled";
  dueDate: Date;
  notes: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true },
    client: { type: Schema.Types.ObjectId, ref: "Client", required: true },
    title: { type: String, required: true, trim: true },
    printType: { type: String, required: true, trim: true },
    items: { type: [OrderItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 18, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: [
        "pending",
        "in-production",
        "quality-check",
        "completed",
        "delivered",
        "cancelled",
      ],
      default: "pending",
    },
    dueDate: { type: Date, required: true },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: true }
);

OrderSchema.index({ client: 1, status: 1 });
OrderSchema.index({ dueDate: 1 });

export const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);
