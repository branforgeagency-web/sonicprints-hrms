import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { nonGstBillSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { calculateTotals } from "@/lib/utils/totals";
import { requireNonGstSession } from "@/lib/auth/non-gst";

const NON_GST = { invoiceType: "without-gst" } as const;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireNonGstSession();
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(nonGstBillSchema.partial().parse(body), body);

    await connectDB();
    const existing = await Invoice.findOne({ _id: id, ...NON_GST }).lean();
    if (!existing) return NextResponse.json({ error: "Bill not found" }, { status: 404 });

    const update: Record<string, unknown> = { ...input };
    delete update.clientId;
    if (input.clientId) update.client = input.clientId;
    if (input.issueDate) update.issueDate = new Date(input.issueDate);
    if (input.dueDate) update.dueDate = new Date(input.dueDate);
    if (input.items) Object.assign(update, calculateTotals(input.items, 0), { taxRate: 0 });
    if (input.status === "paid" && existing.status !== "paid") update.paidDate = new Date();
    else if (input.status && input.status !== "paid" && existing.status === "paid") update.paidDate = null;

    const bill = await Invoice.findOneAndUpdate({ _id: id, ...NON_GST }, update, {
      new: true,
      runValidators: true,
    })
      .populate("client", "name company email address gstNumber")
      .lean();
    return NextResponse.json({ bill });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireNonGstSession();
    const { id } = await context.params;
    await connectDB();
    const deleted = await Invoice.findOneAndDelete({ _id: id, ...NON_GST }).lean();
    if (!deleted) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
