import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IClient extends Document {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  gstNumber: string;
  status: "active" | "inactive" | "prospect";
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const ClientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, default: "" },
    gstNumber: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["active", "inactive", "prospect"],
      default: "active",
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

ClientSchema.index({ company: 1 });
ClientSchema.index({ status: 1 });

export const Client: Model<IClient> =
  mongoose.models.Client || mongoose.model<IClient>("Client", ClientSchema);
