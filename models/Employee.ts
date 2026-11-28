import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { UserRole } from "@/lib/permissions/roles";

export interface IEmployee extends Document {
  employeeCode: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  department: string;
  designation: string;
  employmentType: "full-time" | "part-time" | "contract" | "intern";
  status: "active" | "on-leave" | "terminated" | "resigned";
  joiningDate: Date;
  baseSalary: number;
  allowances: number;
  bankAccount: string;
  address: string;
  emergencyContact: string;
  avatarUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    employeeCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, default: "", trim: true },
    role: {
      type: String,
      enum: ["admin", "hr", "manager", "employee"],
      default: "employee",
    },
    department: { type: String, required: true, trim: true },
    designation: { type: String, required: true, trim: true },
    employmentType: {
      type: String,
      enum: ["full-time", "part-time", "contract", "intern"],
      default: "full-time",
    },
    status: {
      type: String,
      enum: ["active", "on-leave", "terminated", "resigned"],
      default: "active",
    },
    joiningDate: { type: Date, default: Date.now },
    baseSalary: { type: Number, required: true, min: 0, default: 0 },
    allowances: { type: Number, min: 0, default: 0 },
    bankAccount: { type: String, default: "" },
    address: { type: String, default: "" },
    emergencyContact: { type: String, default: "" },
    avatarUrl: { type: String, default: "" },
  },
  { timestamps: true }
);

EmployeeSchema.index({ role: 1, status: 1 });
EmployeeSchema.index({ department: 1 });

export const Employee: Model<IEmployee> =
  mongoose.models.Employee || mongoose.model<IEmployee>("Employee", EmployeeSchema);
