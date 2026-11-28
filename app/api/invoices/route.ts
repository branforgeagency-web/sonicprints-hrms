import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { invoiceSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { calculateTotals } from "@/lib/utils/totals";
import { markOverdueInvoices } from "@/services/invoice.service";

export async function GET(request: Request) {
  try {
    await requireRoles(["admin"]);
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    await markOverdueInvoices();

    const query: Record<string, unknown> = {};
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
    const session = await requireRoles(["admin"]);
    const body = await request.json();
    const input = invoiceSchema.parse(body);

    const { items, subtotal, taxAmount, totalAmount } = calculateTotals(
      input.items,
      input.taxRate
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
      client: input.clientId,
      order: input.orderId || null,
      items,
      subtotal,
      taxRate: input.taxRate,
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
