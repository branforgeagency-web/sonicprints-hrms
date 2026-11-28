import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ProjectsClient } from "@/components/modules/projects-client";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { Client } from "@/models/Client";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  await connectDB();
  const [employees, clients] = await Promise.all([
    Employee.find({ status: "active" }).select("name employeeCode").sort({ name: 1 }).lean(),
    Client.find({ status: "active" }).select("company").sort({ company: 1 }).lean(),
  ]);

  return (
    <AuthenticatedShell routePath="/projects">
      <ProjectsClient
        currentUserRole={session.role}
        employees={JSON.parse(JSON.stringify(employees))}
        clients={JSON.parse(JSON.stringify(clients))}
      />
    </AuthenticatedShell>
  );
}
