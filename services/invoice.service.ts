import { connectDB } from "@/lib/mongodb/connect";
import { Invoice } from "@/models/Invoice";
import { businessDate } from "@/lib/utils/dates";

/** Sent invoices past their due date are flagged as overdue (run before listing / dashboards). */
export async function markOverdueInvoices() {
  await connectDB();
  await Invoice.updateMany(
    { status: "sent", dueDate: { $lt: businessDate() } },
    { $set: { status: "overdue" } }
  );
}
