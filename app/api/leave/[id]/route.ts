import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Leave } from "@/models/Leave";
import { leaveActionSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { businessDate } from "@/lib/utils/dates";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = leaveActionSchema.parse(body);

    await connectDB();
    const leave = await Leave.findById(id);
    if (!leave) {
      return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
    }

    const isOwner = String(leave.employee) === session.employeeId;
    const isHrOrAdmin = ["admin", "hr"].includes(session.role);

    if (input.status === "cancelled") {
      if (!isOwner && !isHrOrAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (!["pending", "approved"].includes(leave.status)) {
        return NextResponse.json(
          { error: `A ${leave.status} leave cannot be cancelled.` },
          { status: 400 }
        );
      }
      if (leave.status === "approved" && !isHrOrAdmin && leave.startDate <= businessDate()) {
        return NextResponse.json(
          { error: "This leave has already started. Ask HR to cancel it." },
          { status: 400 }
        );
      }
      leave.status = "cancelled";
      if (input.reviewNotes) leave.reviewNotes = input.reviewNotes;
    } else {
      if (!["admin", "hr", "manager"].includes(session.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (isOwner && session.role !== "admin") {
        return NextResponse.json(
          { error: "You cannot approve or reject your own leave request." },
          { status: 403 }
        );
      }
      if (leave.status !== "pending") {
        return NextResponse.json(
          { error: `This leave is already ${leave.status}.` },
          { status: 400 }
        );
      }
      leave.status = input.status;
      leave.reviewedBy = session.employeeId as unknown as typeof leave.reviewedBy;
      leave.reviewedAt = new Date();
      if (input.reviewNotes) leave.reviewNotes = input.reviewNotes;
    }

    await leave.save();

    const updated = await Leave.findById(id)
      .populate("employee", "name employeeCode department designation")
      .populate("reviewedBy", "name employeeCode")
      .lean();

    return NextResponse.json({ leave: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Admin / HR can delete any leave request; staff can delete their own pending request. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    await connectDB();
    const leave = await Leave.findById(id).select("employee status").lean();
    if (!leave) return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
    const isHrOrAdmin = ["admin", "hr"].includes(session.role);
    const isOwner = String(leave.employee) === session.employeeId;
    if (!isHrOrAdmin && !(isOwner && leave.status === "pending")) {
      return NextResponse.json(
        { error: isOwner ? "Only pending requests can be deleted. Ask HR for others." : "Forbidden" },
        { status: 403 }
      );
    }
    await Leave.deleteOne({ _id: leave._id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
