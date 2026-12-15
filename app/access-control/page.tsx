import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { AccessControlClient } from "@/components/modules/access-control-client";

export const dynamic = "force-dynamic";

export default async function AccessControlPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/access-control">
      <AccessControlClient />
    </AuthenticatedShell>
  );
}
