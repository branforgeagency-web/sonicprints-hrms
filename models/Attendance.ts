import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IAttendance extends Document {
  employee: Types.ObjectId;
  date: Date;
  checkIn?: Date;
  checkOut?: Date;
  totalHours: number;
  status: "present" | "absent" | "half-day" | "late" | "remote";
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: Date, required: true },
    checkIn: { type: Date },
    checkOut: { type: Date },
    totalHours: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["present", "absent", "half-day", "late", "remote"],
      default: "present",
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

AttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ date: -1 });

export const Attendance: Model<IAttendance> =
  mongoose.models.Attendance ||
  mongoose.model<IAttendance>("Attendance", AttendanceSchema);
