import { NextResponse } from "next/server";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Expense } from "@/models/Expense";
import { expenseActionSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["admin", "hr"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = expenseActionSchema.parse(body);

    await connectDB();
    const existing = await Expense.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }
    if (String(existing.submittedBy) === session.employeeId && session.role !== "admin") {
      return NextResponse.json(
        { error: "You cannot review your own expense claim." },
        { status: 403 }
      );
    }

    const allowed: Record<string, string[]> = {
      pending: ["approved", "rejected"],
      approved: ["reimbursed", "rejected"],
      rejected: ["pending"],
      reimbursed: [],
    };
    if (!allowed[existing.status]?.includes(input.status)) {
      return NextResponse.json(
        { error: `Cannot change an expense from ${existing.status} to ${input.status}.` },
        { status: 400 }
      );
    }

    const update: Record<string, unknown> = { status: input.status };
    if (input.status === "approved" || input.status === "reimbursed") {
      update.approvedBy = session.employeeId;
    } else {
      update.$unset = { approvedBy: 1 };
    }

    const expense = await Expense.findByIdAndUpdate(id, update, { new: true })
      .populate("submittedBy", "name employeeCode department")
      .lean();

    if (!expense) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }
    return NextResponse.json({ expense });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Admin can delete any claim; staff can delete their own claim while it is still pending.
    const session = await requireAuth();
    const { id } = await context.params;
    await connectDB();
    const claim = await Expense.findById(id).select("submittedBy status").lean();
    if (!claim) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }
    const isOwner = String(claim.submittedBy) === session.employeeId;
    if (session.role !== "admin" && !(isOwner && claim.status === "pending")) {
      return NextResponse.json(
        { error: isOwner ? "Only pending claims can be deleted. Ask Admin for others." : "Forbidden" },
        { status: 403 }
      );
    }
    await Expense.deleteOne({ _id: claim._id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
