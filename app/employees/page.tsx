import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { EmployeesClient } from "@/components/modules/employees-client";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!["admin", "hr", "manager"].includes(session.role)) {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/employees">
      <EmployeesClient currentUserRole={session.role} />
    </AuthenticatedShell>
  );
}
