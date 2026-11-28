import { connectDB } from "@/lib/mongodb/connect";
import { Project } from "@/models/Project";
import { Task } from "@/models/Task";
import mongoose from "mongoose";

export async function listProjects(filters?: {
  status?: string;
  managerId?: string;
  memberId?: string;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (filters?.status && filters.status !== "all") query.status = filters.status;
  if (filters?.managerId && mongoose.isValidObjectId(filters.managerId)) {
    query.manager = filters.managerId;
  }
  if (filters?.memberId && mongoose.isValidObjectId(filters.memberId)) {
    query.$or = [
      { manager: filters.memberId },
      { teamMembers: filters.memberId },
    ];
  }

  return Project.find(query)
    .populate("client", "name company")
    .populate("order", "orderNumber title")
    .populate("manager", "name employeeCode")
    .populate("teamMembers", "name employeeCode designation")
    .sort({ createdAt: -1 })
    .lean();
}

export async function listTasks(filters?: {
  projectId?: string;
  assigneeId?: string;
  status?: string;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (filters?.projectId && mongoose.isValidObjectId(filters.projectId)) {
    query.project = filters.projectId;
  }
  if (filters?.assigneeId && mongoose.isValidObjectId(filters.assigneeId)) {
    query.assignee = filters.assigneeId;
  }
  if (filters?.status && filters.status !== "all") {
    query.status = filters.status;
  }

  return Task.find(query)
    .populate("project", "name code")
    .populate("assignee", "name employeeCode designation")
    .populate("assignedBy", "name employeeCode")
    .sort({ createdAt: -1 })
    .lean();
}
