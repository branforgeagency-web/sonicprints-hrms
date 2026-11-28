import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { PayrollClient } from "@/components/modules/payroll-client";

export const dynamic = "force-dynamic";

export default async function PayrollPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/payroll">
      <PayrollClient currentUserRole={session.role} />
    </AuthenticatedShell>
  );
}
