import { FolderKanban, CheckSquare, Printer, CalendarOff } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { LowStockCard } from "@/components/dashboard/low-stock-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusVariant } from "@/components/ui/badge";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { getManagerDashboardData } from "@/services/dashboard.service";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ManagerDashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getManagerDashboardData(session.employeeId);
  const { metrics } = data;

  return (
    <AuthenticatedShell routePath="/dashboard/manager">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manager Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Production orders, assigned projects, team tasks, and leave queue.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Managed Projects"
            value={metrics.totalProjects}
            icon={<FolderKanban className="h-5 w-5" />}
          />
          <StatCard
            title="Open Tasks"
            value={metrics.openTasks}
            icon={<CheckSquare className="h-5 w-5" />}
            accentClass="bg-blue-50 text-blue-600"
          />
          <StatCard
            title="Active Orders"
            value={metrics.activeOrdersCount}
            icon={<Printer className="h-5 w-5" />}
            accentClass="bg-violet-50 text-violet-600"
          />
          <StatCard
            title="Pending Leaves"
            value={metrics.pendingLeaves}
            icon={<CalendarOff className="h-5 w-5" />}
            accentClass="bg-amber-50 text-amber-600"
          />
        </div>

        <LowStockCard />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Active Production Orders</CardTitle>
            </CardHeader>
            <CardContent>
              {data.activeOrders.length === 0 ? (
                <p className="text-sm text-slate-500">No active orders.</p>
              ) : (
                <DataTableWrapper label="Active production orders">
                  <TableHead>
                    <tr>
                      <Th>Order #</Th>
                      <Th>Title</Th>
                      <Th>Due Date</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.activeOrders.map((order: {
                      _id: string;
                      orderNumber: string;
                      title: string;
                      dueDate: string;
                      status: string;
                    }) => (
                      <TableRow key={order._id}>
                        <Td className="font-medium">{order.orderNumber}</Td>
                        <Td>{order.title}</Td>
                        <Td>{formatDate(order.dueDate)}</Td>
                        <Td>
                          <Badge variant={statusVariant(order.status)}>
                            {order.status}
                          </Badge>
                        </Td>
                      </TableRow>
                    ))}
                  </tbody>
                </DataTableWrapper>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Team Tasks</CardTitle>
            </CardHeader>
            <CardContent>
              {data.tasks.length === 0 ? (
                <p className="text-sm text-slate-500">No tasks assigned yet.</p>
              ) : (
                <DataTableWrapper label="Recent team tasks">
                  <TableHead>
                    <tr>
                      <Th>Task</Th>
                      <Th>Assignee</Th>
                      <Th>Priority</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.tasks.map((task: {
                      _id: string;
                      title: string;
                      priority: string;
                      status: string;
                      assignee?: { name?: string };
                    }) => (
                      <TableRow key={task._id}>
                        <Td className="font-medium">{task.title}</Td>
                        <Td>{task.assignee?.name || "—"}</Td>
                        <Td>
                          <Badge variant={statusVariant(task.priority)}>
                            {task.priority}
                          </Badge>
                        </Td>
                        <Td>
                          <Badge variant={statusVariant(task.status)}>
                            {task.status}
                          </Badge>
                        </Td>
                      </TableRow>
                    ))}
                  </tbody>
                </DataTableWrapper>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AuthenticatedShell>
  );
}
