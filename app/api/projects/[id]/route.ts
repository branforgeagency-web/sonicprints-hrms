import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Project } from "@/models/Project";
import { Task } from "@/models/Task";
import { projectSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["admin", "manager"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(projectSchema.partial().parse(body), body);

    await connectDB();
    const existing = await Project.findById(id).select("manager").lean();
    if (!existing) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (session.role === "manager" && String(existing.manager) !== session.employeeId) {
      return NextResponse.json(
        { error: "Only the project's manager or an Admin can edit this project." },
        { status: 403 }
      );
    }

    const update: Record<string, unknown> = { ...input };
    if ("clientId" in input) {
      update.client = input.clientId || null;
      delete update.clientId;
    }
    if ("orderId" in input) {
      update.order = input.orderId || null;
      delete update.orderId;
    }
    if (input.managerId) {
      update.manager = input.managerId;
      delete update.managerId;
    }
    if (input.teamMemberIds) {
      update.teamMembers = input.teamMemberIds;
      delete update.teamMemberIds;
    }
    if (input.startDate) update.startDate = new Date(input.startDate);
    if ("endDate" in input) {
      update.endDate = input.endDate ? new Date(input.endDate) : null;
    }

    const project = await Project.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    })
      .populate("client", "name company")
      .populate("manager", "name employeeCode")
      .populate("teamMembers", "name employeeCode")
      .lean();

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json({ project });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    await connectDB();
    const deleted = await Project.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    // Remove the project's tasks so they don't linger without a project.
    await Task.deleteMany({ project: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
