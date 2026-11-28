import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SettingsClient } from "@/components/modules/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") {
    redirect("/dashboard/employee");
  }

  return (
    <AuthenticatedShell routePath="/settings">
      <SettingsClient />
    </AuthenticatedShell>
  );
}
