import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/** Built-in categories; more can be added by users (see StockOption). */
export const STOCK_CATEGORIES = [
  "paper",
  "ink",
  "toner",
  "vinyl",
  "flex",
  "plates",
  "lamination",
  "packaging",
  "other",
] as const;

export const STOCK_UNITS = [
  "sheets",
  "reams",
  "rolls",
  "meters",
  "sq-ft",
  "kg",
  "litres",
  "ml",
  "pcs",
  "boxes",
] as const;

/** Any category value from the StockOption list. */
export type StockCategory = string;

export interface IStockItem extends Document {
  sku: string;
  name: string;
  category: StockCategory;
  unit: string;
  currentQty: number;
  reorderLevel: number;
  avgCost: number;
  location: string;
  preferredSupplier?: Types.ObjectId | null;
  isActive: boolean;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const StockItemSchema = new Schema<IStockItem>(
  {
    sku: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, lowercase: true, default: "paper" },
    unit: { type: String, required: true, trim: true, default: "pcs" },
    currentQty: { type: Number, required: true, default: 0 },
    reorderLevel: { type: Number, required: true, min: 0, default: 10 },
    avgCost: { type: Number, min: 0, default: 0 },
    location: { type: String, default: "", trim: true },
    preferredSupplier: { type: Schema.Types.ObjectId, ref: "Supplier", default: null },
    isActive: { type: Boolean, default: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

StockItemSchema.index({ isActive: 1, category: 1 });
StockItemSchema.index({ currentQty: 1, reorderLevel: 1 });

export const StockItem: Model<IStockItem> =
  mongoose.models.StockItem ||
  mongoose.model<IStockItem>("StockItem", StockItemSchema);
