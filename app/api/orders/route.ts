import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Order } from "@/models/Order";
import { orderSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { calculateTotals } from "@/lib/utils/totals";
import { getOrderMaterialCosts } from "@/services/stock.service";

export async function GET(request: Request) {
  try {
    await requireSection(["orders", "stock"]);
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const query: Record<string, unknown> = {};
    if (status && status !== "all") query.status = status;

    const orders = await Order.find(query)
      .populate("client", "name company email")
      .populate("createdBy", "name employeeCode")
      .sort({ createdAt: -1 })
      .lean();

    // Material cost from stock issued to each order (issues minus returns).
    const materialCosts = await getOrderMaterialCosts(orders.map((o) => o._id));
    return NextResponse.json({
      orders: orders.map((o) => ({ ...o, materialCost: materialCosts.get(String(o._id)) ?? 0 })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSection("orders");
    const body = await request.json();
    const input = orderSchema.parse(body);

    const { items, subtotal, taxAmount, totalAmount } = calculateTotals(
      input.items,
      input.taxRate
    );

    await connectDB();
    const order = await Order.create({
      orderNumber: input.orderNumber,
      client: input.clientId,
      title: input.title,
      printType: input.printType,
      items,
      subtotal,
      taxRate: input.taxRate,
      taxAmount,
      totalAmount,
      status: input.status,
      dueDate: new Date(input.dueDate),
      notes: input.notes,
      createdBy: session.employeeId,
    });

    const populated = await Order.findById(order._id)
      .populate("client", "name company email")
      .lean();

    return NextResponse.json({ order: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
