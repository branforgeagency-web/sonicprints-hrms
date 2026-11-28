import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Client } from "@/models/Client";
import { clientSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { pickProvided } from "@/lib/utils/patch";
import { Order } from "@/models/Order";
import { Invoice } from "@/models/Invoice";
import { Project } from "@/models/Project";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRoles(["admin", "manager"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = pickProvided(clientSchema.partial().parse(body), body);

    await connectDB();
    const client = await Client.findByIdAndUpdate(id, input, {
      new: true,
      runValidators: true,
    }).lean();
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }
    return NextResponse.json({ client });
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
    const [hasOrders, hasInvoices, hasProjects] = await Promise.all([
      Order.exists({ client: id }),
      Invoice.exists({ client: id }),
      Project.exists({ client: id }),
    ]);
    if (hasOrders || hasInvoices || hasProjects) {
      return NextResponse.json(
        {
          error:
            "This client has orders, invoices or projects. Mark the client as Inactive instead of deleting.",
        },
        { status: 409 }
      );
    }
    const deleted = await Client.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
