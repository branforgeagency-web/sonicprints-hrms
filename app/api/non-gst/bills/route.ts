import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { Settings } from "@/models/Settings";
import { nonGstBillSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { calculateTotals } from "@/lib/utils/totals";
import { markOverdueInvoices } from "@/services/invoice.service";
import { requireNonGstSession } from "@/lib/auth/non-gst";
import { APP_TIMEZONE, businessDate } from "@/lib/utils/dates";

const NON_GST = { invoiceType: "without-gst" } as const;

export async function GET(request: Request) {
  try {
    await requireNonGstSession();
    await connectDB();
    await markOverdueInvoices();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const query: Record<string, unknown> = { ...NON_GST };
    if (status && status !== "all") query.status = status;

    const monthStart = businessDate();
    monthStart.setUTCDate(1);

    const [bills, totals, thisMonth, settings] = await Promise.all([
      Invoice.find(query)
        .populate("client", "name company email address gstNumber")
        .sort({ issueDate: -1, createdAt: -1 })
        .lean(),
      Invoice.aggregate<{ _id: string; total: number; count: number }>([
        { $match: { ...NON_GST, status: { $ne: "cancelled" } } },
        { $group: { _id: "$status", total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
      ]),
      Invoice.aggregate<{ total: number; count: number }>([
        { $match: { ...NON_GST, status: { $ne: "cancelled" }, issueDate: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
      ]),
      Settings.findOne({ key: "global" }).select("companyName companyAddress companyPhone companyEmail").lean(),
    ]);

    const sum = (pred: (s: string) => boolean) =>
      totals.filter((t) => pred(t._id)).reduce((a, t) => ({ total: a.total + t.total, count: a.count + t.count }), {
        total: 0,
        count: 0,
      });

    return NextResponse.json({
      bills,
      company: {
        companyName: settings?.companyName ?? "Sonic Prints",
        companyAddress: settings?.companyAddress ?? "",
        companyPhone: settings?.companyPhone ?? "",
        companyEmail: settings?.companyEmail ?? "",
      },
      summary: {
        billed: sum(() => true),
        paid: sum((s) => s === "paid"),
        outstanding: sum((s) => s !== "paid" && s !== "draft"),
        overdue: sum((s) => s === "overdue"),
        thisMonth: { total: thisMonth[0]?.total ?? 0, count: thisMonth[0]?.count ?? 0 },
        timezone: APP_TIMEZONE,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireNonGstSession();
    const input = nonGstBillSchema.parse(await request.json());
    if (new Date(input.dueDate) < new Date(input.issueDate)) {
      return NextResponse.json({ error: "Due date cannot be before the issue date" }, { status: 400 });
    }
    await connectDB();
    if (!(await Client.exists({ _id: input.clientId }))) {
      return NextResponse.json({ error: "Client not found" }, { status: 400 });
    }
    const { items, subtotal, taxAmount, totalAmount } = calculateTotals(input.items, 0);
    const bill = await Invoice.create({
      invoiceNumber: input.invoiceNumber,
      invoiceType: "without-gst",
      client: input.clientId,
      order: null,
      items,
      subtotal,
      taxRate: 0,
      taxAmount,
      totalAmount,
      issueDate: new Date(input.issueDate),
      dueDate: new Date(input.dueDate),
      status: input.status,
      paidDate: input.status === "paid" ? new Date() : undefined,
      notes: input.notes,
      createdBy: null,
    });
    const populated = await Invoice.findById(bill._id)
      .populate("client", "name company email address gstNumber")
      .lean();
    return NextResponse.json({ bill: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
