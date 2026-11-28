import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Task } from "@/models/Task";
import { taskSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { listTasks } from "@/services/project.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);

    const tasks = await listTasks({
      projectId: searchParams.get("projectId") || undefined,
      assigneeId:
        session.role === "employee"
          ? session.employeeId
          : searchParams.get("assigneeId") || undefined,
      status: searchParams.get("status") || undefined,
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRoles(["admin", "manager"]);
    const body = await request.json();
    const input = taskSchema.parse(body);

    await connectDB();
    const task = await Task.create({
      title: input.title,
      description: input.description,
      project: input.projectId,
      assignee: input.assigneeId,
      assignedBy: session.employeeId,
      status: input.status,
      priority: input.priority,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      estimatedHours: input.estimatedHours,
    });

    const populated = await Task.findById(task._id)
      .populate("project", "name code")
      .populate("assignee", "name employeeCode")
      .lean();

    return NextResponse.json({ task: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
