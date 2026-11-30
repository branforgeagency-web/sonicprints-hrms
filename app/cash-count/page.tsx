import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { CashCountClient } from "@/components/modules/cash-count-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function CashCountPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/cash-count">
      <CashCountClient canManage={canManageSales(session.role)} />
    </AuthenticatedShell>
  );
}
