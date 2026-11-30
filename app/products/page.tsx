import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ProductsClient } from "@/components/modules/products-client";
import { canManageSales } from "@/lib/permissions/sales";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AuthenticatedShell routePath="/products">
      <ProductsClient canManage={canManageSales(session.role)} />
    </AuthenticatedShell>
  );
}
