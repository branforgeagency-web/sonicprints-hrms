import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { InvoicesClient } from "@/components/modules/invoices-client";
import { connectDB } from "@/lib/mongodb/connect";
import { Client } from "@/models/Client";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") {
    redirect("/dashboard/employee");
  }

  await connectDB();
  const clients = await Client.find({ status: "active" })
    .select("company name")
    .sort({ company: 1 })
    .lean();

  return (
    <AuthenticatedShell routePath="/invoices">
      <InvoicesClient clients={JSON.parse(JSON.stringify(clients))} />
    </AuthenticatedShell>
  );
}
