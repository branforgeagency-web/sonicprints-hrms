import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { invoiceSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { calculateTotals } from "@/lib/utils/totals";
import { markOverdueInvoices } from "@/services/invoice.service";
import { NOT_NON_GST } from "@/lib/auth/non-gst";

export async function GET(request: Request) {
  try {
    await requireSection("invoices");
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    await markOverdueInvoices();

    // Without-GST bills live only in the separate /non-gst area.
    const query: Record<string, unknown> = { ...NOT_NON_GST };
    if (status && status !== "all") query.status = status;

    const invoices = await Invoice.find(query)
      .populate("client", "name company email address gstNumber")
      .populate("order", "orderNumber title")
      .sort({ issueDate: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({ invoices });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSection("invoices");
    const body = await request.json();
    // The main app only creates GST invoices.
    const input = { ...invoiceSchema.parse(body), invoiceType: "with-gst" as const };

    const effectiveTaxRate = input.taxRate;

    const { items, subtotal, taxAmount, totalAmount } = calculateTotals(
      input.items,
      effectiveTaxRate
    );
    if (new Date(input.dueDate) < new Date(input.issueDate)) {
      return NextResponse.json(
        { error: "Due date cannot be before the issue date" },
        { status: 400 }
      );
    }

    await connectDB();
    const invoice = await Invoice.create({
      invoiceNumber: input.invoiceNumber,
      invoiceType: input.invoiceType,
      client: input.clientId,
      order: input.orderId || null,
      items,
      subtotal,
      taxRate: effectiveTaxRate,
      taxAmount,
      totalAmount,
      issueDate: new Date(input.issueDate),
      dueDate: new Date(input.dueDate),
      status: input.status,
      paidDate: input.status === "paid" ? new Date() : undefined,
      notes: input.notes,
      createdBy: session.employeeId,
    });

    const populated = await Invoice.findById(invoice._id)
      .populate("client", "name company email address gstNumber")
      .lean();

    return NextResponse.json({ invoice: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
