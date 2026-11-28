import * as React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { canAccessRoute } from "@/lib/permissions/roles";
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

  return (
    <PortalShell
      user={{
        employeeId: session.employeeId,
        name: session.name,
        email: session.email,
        role: session.role,
        department: session.department,
      }}
    >
      {children}
    </PortalShell>
  );
}
