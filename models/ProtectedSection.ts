import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * A separate area of the app with its own login (currently only "non-gst":
 * the Without-GST billing desk). It is not tied to any staff account.
 * `version` goes up on every password change, which invalidates every open unlock.
 */
export interface IProtectedSection extends Document {
  key: string;
  /** Login email for this section (not tied to any staff account). */
  email: string;
  passwordHash: string;
  version: number;
  /** True while the starter login from .env is in use; cleared when a manager sets a real one. */
  isStarter: boolean;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ProtectedSectionSchema = new Schema<IProtectedSection>(
  {
    key: { type: String, required: true, unique: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    version: { type: Number, required: true, default: 1 },
    isStarter: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true }
);

export const ProtectedSection: Model<IProtectedSection> =
  mongoose.models.ProtectedSection ||
  mongoose.model<IProtectedSection>("ProtectedSection", ProtectedSectionSchema);
