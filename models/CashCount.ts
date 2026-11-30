import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export const NOTE_VALUES = [500, 200, 100, 50, 20, 10] as const;
export const COIN_VALUES = [10, 5, 2, 1] as const;

/** Physical cash in the drawer, counted once per day by denomination. */
export interface ICashCount extends Document {
  date: Date;
  notes: Record<string, number>; // "500" -> pieces
  coins: Record<string, number>; // "10" -> pieces
  notesTotal: number;
  coinsTotal: number;
  total: number;
  remarks: string;
  countedBy: Types.ObjectId;
  countedByName: string;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}


const CashCountSchema = new Schema<ICashCount>(
  {
    date: { type: Date, required: true, unique: true },
    // Maps keyed by face value ("500", "10"…); numeric-looking keys are safe in a Map.
    notes: { type: Map, of: { type: Number, min: 0 }, default: {} },
    coins: { type: Map, of: { type: Number, min: 0 }, default: {} },
    notesTotal: { type: Number, default: 0 },
    coinsTotal: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    remarks: { type: String, default: "", trim: true },
    countedBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    countedByName: { type: String, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true }
);

export const CashCount: Model<ICashCount> =
  mongoose.models.CashCount || mongoose.model<ICashCount>("CashCount", CashCountSchema);
