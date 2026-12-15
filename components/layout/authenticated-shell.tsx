import * as React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { canAccessRoute, getDefaultDashboardPath } from "@/lib/permissions/roles";
import { canRoleOpenPath, getVisibleSections } from "@/lib/permissions/access-control";
import { PortalShell } from "@/components/layout/portal-shell";

export async function AuthenticatedShell({
  routePath,
  children,
}: {
  routePath: string;
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!canAccessRoute(session.role, routePath)) {
    redirect("/dashboard/employee");
  }
  // Sections the admin turned off for this role in Access Control.
  if (!(await canRoleOpenPath(session.role, routePath))) {
    redirect(getDefaultDashboardPath(session.role));
  }

  const visibleSections = await getVisibleSections(session.role);

  return (
    <PortalShell
      user={{
        employeeId: session.employeeId,
        name: session.name,
        email: session.email,
        role: session.role,
        department: session.department,
      }}
      visibleSections={visibleSections}
    >
      {children}
    </PortalShell>
  );
}
