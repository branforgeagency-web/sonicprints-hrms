import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ReportsClient } from "@/components/modules/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/reports">
      <ReportsClient />
    </AuthenticatedShell>
  );
}
