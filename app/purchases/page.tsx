import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { PurchasesClient } from "@/components/modules/purchases-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/purchases">
      <PurchasesClient canManage={canManageSales(session.role)} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
