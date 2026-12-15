import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { NOT_NON_GST } from "@/lib/auth/non-gst";
import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { invoiceSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { calculateTotals } from "@/lib/utils/totals";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSection("invoices");
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(invoiceSchema.partial().parse(body), body);
    // Invoice type can't be changed here; Without-GST bills belong to the separate area.
    delete input.invoiceType;

    await connectDB();
    const existing = await Invoice.findOne({ _id: id, ...NOT_NON_GST }).lean();
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const update: Record<string, unknown> = { ...input };
    delete update.clientId;
    delete update.orderId;
    if (input.clientId) update.client = input.clientId;
    if ("orderId" in input) update.order = input.orderId || null;
    if (input.issueDate) update.issueDate = new Date(input.issueDate);
    if (input.dueDate) update.dueDate = new Date(input.dueDate);

    if (input.items || input.taxRate !== undefined) {
      Object.assign(
        update,
        calculateTotals(input.items ?? existing.items, input.taxRate ?? existing.taxRate)
      );
    }

    // Record the paid date only when the invoice actually becomes paid.
    if (input.status === "paid" && existing.status !== "paid") {
      update.paidDate = new Date();
    } else if (input.status && input.status !== "paid" && existing.status === "paid") {
      update.paidDate = null;
    }

    const invoice = await Invoice.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    })
      .populate("client", "name company email address gstNumber")
      .lean();

    return NextResponse.json({ invoice });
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
    const deleted = await Invoice.findOneAndDelete({ _id: id, ...NOT_NON_GST }).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
