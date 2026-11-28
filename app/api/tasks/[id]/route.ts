import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Task } from "@/models/Task";
import { taskSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(taskSchema.partial().parse(body), body);

    await connectDB();
    const existing = await Task.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    let update: Record<string, unknown>;

    if (session.role === "admin" || session.role === "manager") {
      update = { ...input };
      delete update.projectId;
      delete update.assigneeId;
      if (input.projectId) update.project = input.projectId;
      if (input.assigneeId) update.assignee = input.assigneeId;
      if ("dueDate" in input) {
        update.dueDate = input.dueDate ? new Date(input.dueDate) : null;
      }
    } else {
      // Employees / HR may only move the status of tasks assigned to them.
      if (String(existing.assignee) !== session.employeeId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (!input.status) {
        return NextResponse.json(
          { error: "You can only update the status of your task." },
          { status: 400 }
        );
      }
      update = { status: input.status };
    }

    const updated = await Task.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    })
      .populate("project", "name code")
      .populate("assignee", "name employeeCode")
      .lean();

    return NextResponse.json({ task: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin", "manager"]);
    const { id } = await context.params;
    await connectDB();
    const deleted = await Task.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
