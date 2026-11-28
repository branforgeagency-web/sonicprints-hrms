import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Project } from "@/models/Project";
import { projectSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { listProjects } from "@/services/project.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);

    const projects = await listProjects({
      status: searchParams.get("status") || undefined,
      memberId: session.role === "employee" ? session.employeeId : undefined,
    });

    const sanitized =
      session.role === "admin"
        ? projects
        : projects.map(({ budget: _b, ...rest }) => rest);

    return NextResponse.json({ projects: sanitized });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRoles(["admin", "manager"]);
    const body = await request.json();
    const input = projectSchema.parse(body);

    await connectDB();
    const project = await Project.create({
      name: input.name,
      code: input.code,
      client: input.clientId || null,
      order: input.orderId || null,
      manager: input.managerId,
      teamMembers: input.teamMemberIds,
      status: input.status,
      priority: input.priority,
      startDate: new Date(input.startDate),
      endDate: input.endDate ? new Date(input.endDate) : null,
      budget: input.budget,
      description: input.description,
    });

    const populated = await Project.findById(project._id)
      .populate("client", "name company")
      .populate("manager", "name employeeCode")
      .populate("teamMembers", "name employeeCode")
      .lean();

    return NextResponse.json({ project: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
