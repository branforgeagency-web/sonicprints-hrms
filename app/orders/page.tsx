import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { OrdersClient } from "@/components/modules/orders-client";
import { connectDB } from "@/lib/mongodb/connect";
import { Client } from "@/models/Client";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!["admin", "manager"].includes(session.role)) {
    redirect("/dashboard/employee");
  }

  await connectDB();
  const clients = await Client.find({ status: "active" })
    .select("company name")
    .sort({ company: 1 })
    .lean();

  return (
    <AuthenticatedShell routePath="/orders">
      <OrdersClient clients={JSON.parse(JSON.stringify(clients))} />
    </AuthenticatedShell>
  );
}
