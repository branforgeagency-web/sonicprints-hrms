import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface ILeave extends Document {
  employee: Types.ObjectId;
  leaveType: string; // from the "leave-type" list ("annual" and "unpaid" are built in)
  startDate: Date;
  endDate: Date;
  days: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  reviewNotes: string;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveSchema = new Schema<ILeave>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    leaveType: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    days: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "Employee" },
    reviewedAt: { type: Date },
    reviewNotes: { type: String, default: "" },
  },
  { timestamps: true }
);

LeaveSchema.index({ employee: 1, status: 1 });
LeaveSchema.index({ startDate: -1 });

export const Leave: Model<ILeave> =
  mongoose.models.Leave || mongoose.model<ILeave>("Leave", LeaveSchema);
