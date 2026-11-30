import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * purchase   – stock in from a supplier
 * issue      – material issued to a specific order
 * return     – unused material returned from an order
 * usage      – general daily consumption not tied to an order (Monthly Register "USED")
 * adjustment – wastage, damage, count corrections, opening stock
 */
export const MOVEMENT_TYPES = ["purchase", "issue", "return", "usage", "adjustment"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const ADJUSTMENT_REASONS = [
  "damage",
  "wastage",
  "count-correction",
  "opening-stock",
  "other",
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

/**
 * Immutable stock ledger. Every change to an item's quantity is one movement.
 * quantity is signed: + adds to stock (purchase, return, positive adjustment),
 * - removes from stock (issue, negative adjustment).
 */
export interface IStockMovement extends Document {
  item: Types.ObjectId;
  type: MovementType;
  quantity: number;
  unitCost: number;
  totalCost: number;
  balanceAfter: number;
  date: Date;
  order?: Types.ObjectId | null;
  /** Set when the movement was made automatically by a Daily Sales entry. */
  sale?: Types.ObjectId | null;
  /** Set when the movement was made by a Daily Purchases entry. */
  purchase?: Types.ObjectId | null;
  supplier?: Types.ObjectId | null;
  billNumber: string;
  reason?: AdjustmentReason | null;
  notes: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    item: { type: Schema.Types.ObjectId, ref: "StockItem", required: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },
    quantity: { type: Number, required: true },
    unitCost: { type: Number, default: 0, min: 0 },
    totalCost: { type: Number, default: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true },
    order: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    sale: { type: Schema.Types.ObjectId, ref: "Sale", default: null },
    purchase: { type: Schema.Types.ObjectId, ref: "Purchase", default: null },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", default: null },
    billNumber: { type: String, default: "", trim: true },
    reason: { type: String, enum: [...ADJUSTMENT_REASONS, null], default: null },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  },
  { timestamps: true }
);

StockMovementSchema.index({ item: 1, date: -1 });
StockMovementSchema.index({ order: 1 });
StockMovementSchema.index({ sale: 1 }, { sparse: true });
StockMovementSchema.index({ purchase: 1 }, { sparse: true });
StockMovementSchema.index({ supplier: 1 });
StockMovementSchema.index({ type: 1, date: -1 });
StockMovementSchema.index({ date: 1, item: 1 });

export const StockMovement: Model<IStockMovement> =
  mongoose.models.StockMovement ||
  mongoose.model<IStockMovement>("StockMovement", StockMovementSchema);
