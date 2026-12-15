import mongoose, { Schema, type Document, type Model } from "mongoose";

/**
 * User-extendable dropdown values used across the app (expense categories, leave types,
 * departments, customer types, UOMs, machines…). Stock category/unit use StockOption.
 * `value` is what records store; `key` (upper-case) prevents duplicates.
 */
export interface IListOption extends Document {
  kind: string;
  value: string;
  key: string;
  label: string;
  /** Built-in values the app logic depends on (e.g. leave type "unpaid"); cannot be removed. */
  locked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ListOptionSchema = new Schema<IListOption>(
  {
    kind: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
    key: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    locked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ListOptionSchema.index({ kind: 1, key: 1 }, { unique: true });

export const ListOption: Model<IListOption> =
  mongoose.models.ListOption || mongoose.model<IListOption>("ListOption", ListOptionSchema);
