import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ClientsClient } from "@/components/modules/clients-client";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!["admin", "manager"].includes(session.role)) {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/clients">
      <ClientsClient currentUserRole={session.role} />
    </AuthenticatedShell>
  );
}
