import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export const STOCK_OPTION_KINDS = ["category", "unit"] as const;
export type StockOptionKind = (typeof STOCK_OPTION_KINDS)[number];

/**
 * User-editable dropdown values for stock items (categories, units).
 * `value` is what is stored on StockItem; `label` is what users see.
 */
export interface IStockOption extends Document {
  kind: StockOptionKind;
  value: string;
  label: string;
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const StockOptionSchema = new Schema<IStockOption>(
  {
    kind: { type: String, enum: STOCK_OPTION_KINDS, required: true },
    value: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true }
);

StockOptionSchema.index({ kind: 1, value: 1 }, { unique: true });

export const StockOption: Model<IStockOption> =
  mongoose.models.StockOption ||
  mongoose.model<IStockOption>("StockOption", StockOptionSchema);
