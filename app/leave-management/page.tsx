import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { LeaveClient } from "@/components/modules/leave-client";

export const dynamic = "force-dynamic";

export default async function LeaveManagementPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AuthenticatedShell routePath="/leave-management">
      <LeaveClient currentUserRole={session.role} currentUserId={session.employeeId} />
    </AuthenticatedShell>
  );
}
