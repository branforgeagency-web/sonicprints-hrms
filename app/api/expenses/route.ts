import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Expense } from "@/models/Expense";
import { expenseSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { assertListValue } from "@/services/lists.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const canViewAll = ["admin", "hr", "manager"].includes(session.role);

    const query: Record<string, unknown> = {};
    if (!canViewAll) query.submittedBy = session.employeeId;
    if (status && status !== "all") query.status = status;

    const expenses = await Expense.find(query)
      .populate("submittedBy", "name employeeCode department")
      .populate("approvedBy", "name employeeCode")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({ expenses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const input = expenseSchema.parse(body);
    await assertListValue("expense-category", input.category);

    await connectDB();
    const expense = await Expense.create({
      title: input.title,
      category: input.category,
      amount: input.amount,
      date: new Date(input.date),
      submittedBy: session.employeeId,
      receiptUrl: input.receiptUrl || "",
      notes: input.notes || "",
      status: "pending",
    });

    const populated = await Expense.findById(expense._id)
      .populate("submittedBy", "name employeeCode department")
      .lean();

    return NextResponse.json({ expense: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
