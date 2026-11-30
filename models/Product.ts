import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Product / rate list. Rates differ by customer type; a product can name the stock material
 * it uses so Daily Sales reduce stock automatically.
 */
export interface IProduct extends Document {
  code: string;
  machine: string;
  name: string;
  nameKey: string;
  uom: string;
  agentRate: number;
  regularRate: number;
  tfRate: number;
  customerRate: number;
  stockItem?: Types.ObjectId | null;
  stockPerUnit: number;
  isActive: boolean;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const rate = { type: Number, default: 0, min: 0 };

const ProductSchema = new Schema<IProduct>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    machine: { type: String, default: "", trim: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true, unique: true },
    uom: { type: String, default: "NOS", trim: true },
    agentRate: rate,
    regularRate: rate,
    tfRate: rate,
    customerRate: rate,
    stockItem: { type: Schema.Types.ObjectId, ref: "StockItem", default: null },
    stockPerUnit: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

ProductSchema.index({ isActive: 1, code: 1 });

export const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);
