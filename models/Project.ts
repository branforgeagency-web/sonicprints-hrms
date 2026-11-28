import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IProject extends Document {
  name: string;
  code: string;
  client?: Types.ObjectId | null;
  order?: Types.ObjectId | null;
  manager: Types.ObjectId;
  teamMembers: Types.ObjectId[];
  status: "planning" | "active" | "on-hold" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  startDate: Date;
  endDate?: Date | null;
  budget: number;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProjectSchema = new Schema<IProject>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, trim: true },
    client: { type: Schema.Types.ObjectId, ref: "Client", default: null },
    order: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    manager: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    teamMembers: [{ type: Schema.Types.ObjectId, ref: "Employee" }],
    status: {
      type: String,
      enum: ["planning", "active", "on-hold", "completed", "cancelled"],
      default: "planning",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    budget: { type: Number, default: 0, min: 0 },
    description: { type: String, default: "" },
  },
  { timestamps: true }
);

ProjectSchema.index({ status: 1 });
ProjectSchema.index({ manager: 1 });

export const Project: Model<IProject> =
  mongoose.models.Project || mongoose.model<IProject>("Project", ProjectSchema);
