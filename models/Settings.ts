import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ISettings extends Document {
  key: string;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  gstNumber: string;
  currency: string;
  defaultTaxRate: number;
  workingHoursPerDay: number;
  defaultAnnualLeaveDays: number;
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettings>(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    companyName: { type: String, default: "Sonic Prints" },
    companyEmail: { type: String, default: "" },
    companyPhone: { type: String, default: "" },
    companyAddress: { type: String, default: "" },
    gstNumber: { type: String, default: "" },
    currency: { type: String, default: "INR" },
    defaultTaxRate: { type: Number, default: 18 },
    workingHoursPerDay: { type: Number, default: 8 },
    defaultAnnualLeaveDays: { type: Number, default: 20 },
  },
  { timestamps: true }
);

export const Settings: Model<ISettings> =
  mongoose.models.Settings ||
  mongoose.model<ISettings>("Settings", SettingsSchema);
