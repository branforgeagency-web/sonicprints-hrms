import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { PaymentsClient } from "@/components/modules/payments-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/payments">
      <PaymentsClient canManage={canManageSales(session.role)} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
