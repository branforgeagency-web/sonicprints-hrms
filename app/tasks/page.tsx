import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { TasksClient } from "@/components/modules/tasks-client";
import { connectDB } from "@/lib/mongodb/connect";
import { Project } from "@/models/Project";
import { Employee } from "@/models/Employee";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  await connectDB();
  const [projects, employees] = await Promise.all([
    Project.find().select("name code").sort({ createdAt: -1 }).lean(),
    Employee.find({ status: "active" }).select("name employeeCode").sort({ name: 1 }).lean(),
  ]);

  return (
    <AuthenticatedShell routePath="/tasks">
      <TasksClient
        currentUserRole={session.role}
        projects={JSON.parse(JSON.stringify(projects))}
        employees={JSON.parse(JSON.stringify(employees))}
      />
    </AuthenticatedShell>
  );
}
