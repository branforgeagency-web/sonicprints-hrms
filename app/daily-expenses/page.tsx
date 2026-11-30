import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { DailyExpensesClient } from "@/components/modules/daily-expenses-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function DailyExpensesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/daily-expenses">
      <DailyExpensesClient canManage={canManageSales(session.role)} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
