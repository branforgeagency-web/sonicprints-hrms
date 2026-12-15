import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Order } from "@/models/Order";
import { Invoice } from "@/models/Invoice";
import { StockMovement } from "@/models/StockMovement";
import { orderSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { calculateTotals } from "@/lib/utils/totals";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSection("orders");
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(orderSchema.partial().parse(body), body);

    await connectDB();
    const existing = await Order.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const update: Record<string, unknown> = { ...input };
    delete update.clientId;
    if (input.clientId) update.client = input.clientId;
    if (input.dueDate) update.dueDate = new Date(input.dueDate);

    // Recalculate totals whenever items or tax rate change, keeping the existing value for the other.
    if (input.items || input.taxRate !== undefined) {
      const totals = calculateTotals(
        input.items ?? existing.items,
        input.taxRate ?? existing.taxRate
      );
      Object.assign(update, totals);
    }

    const order = await Order.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    })
      .populate("client", "name company email")
      .lean();

    return NextResponse.json({ order });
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
    if (await StockMovement.exists({ order: id })) {
      return NextResponse.json(
        { error: "Stock has been issued to this order. Cancel the order instead of deleting it." },
        { status: 409 }
      );
    }
    if (await Invoice.exists({ order: id })) {
      return NextResponse.json(
        { error: "This order has an invoice. Cancel the order instead of deleting it." },
        { status: 409 }
      );
    }
    const deleted = await Order.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
