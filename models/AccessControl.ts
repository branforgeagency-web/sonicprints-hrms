import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Which roles see each sidebar section (one document, key "global").
 * `sections` maps a section key (see lib/permissions/sidebar.ts) to role names.
 */
export interface IAccessControl extends Document {
  key: string;
  sections: Record<string, string[]>;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const AccessControlSchema = new Schema<IAccessControl>(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    sections: { type: Schema.Types.Mixed, default: {} },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
  },
  { timestamps: true, minimize: false }
);

export const AccessControl: Model<IAccessControl> =
  mongoose.models.AccessControl ||
  mongoose.model<IAccessControl>("AccessControl", AccessControlSchema);
