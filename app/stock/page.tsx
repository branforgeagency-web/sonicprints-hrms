import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StockClient } from "@/components/modules/stock-client";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AuthenticatedShell routePath="/stock">
      <StockClient currentUserRole={session.role} />
    </AuthenticatedShell>
  );
}
