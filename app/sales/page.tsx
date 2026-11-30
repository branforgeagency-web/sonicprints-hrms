import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SalesClient } from "@/components/modules/sales-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/sales">
      <SalesClient canManage={canManageSales(session.role)} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
