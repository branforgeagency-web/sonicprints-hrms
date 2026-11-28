import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ExpensesClient } from "@/components/modules/expenses-client";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AuthenticatedShell routePath="/expenses">
      <ExpensesClient currentUserRole={session.role} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
