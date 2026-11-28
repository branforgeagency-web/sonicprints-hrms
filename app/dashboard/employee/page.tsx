import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { QuickAttendanceCard } from "@/components/dashboard/quick-attendance-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusVariant } from "@/components/ui/badge";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { getEmployeeDashboardData } from "@/services/dashboard.service";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function EmployeeDashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getEmployeeDashboardData(session.employeeId);

  return (
    <AuthenticatedShell routePath="/dashboard/employee">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">
            Welcome, {session.name}
          </h1>
          <p className="text-sm text-[#5c665e]">
            Your daily attendance, assigned tasks, and leave requests.
          </p>
        </div>

        <QuickAttendanceCard todayAttendance={data.todayAttendance} />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>My Assigned Tasks</CardTitle>
            </CardHeader>
            <CardContent>
              {data.myTasks.length === 0 ? (
                <p className="text-sm text-[#5c665e]">No tasks assigned to you.</p>
              ) : (
                <DataTableWrapper label="My assigned tasks">
                  <TableHead>
                    <tr>
                      <Th>Task</Th>
                      <Th>Project</Th>
                      <Th>Due Date</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.myTasks.map((t: {
                      _id: string;
                      title: string;
                      dueDate?: string;
                      status: string;
                      project?: { name?: string };
                    }) => (
                      <TableRow key={t._id}>
                        <Td className="font-medium">{t.title}</Td>
                        <Td>{t.project?.name || "—"}</Td>
                        <Td>{formatDate(t.dueDate)}</Td>
                        <Td>
                          <Badge variant={statusVariant(t.status)}>
                            {t.status}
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
              <CardTitle>My Leave Requests</CardTitle>
            </CardHeader>
            <CardContent>
              {data.myLeaves.length === 0 ? (
                <p className="text-sm text-[#5c665e]">No leave requests submitted.</p>
              ) : (
                <DataTableWrapper label="My leave requests">
                  <TableHead>
                    <tr>
                      <Th>Type</Th>
                      <Th>Dates</Th>
                      <Th>Days</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.myLeaves.map((lv: {
                      _id: string;
                      leaveType: string;
                      startDate: string;
                      endDate: string;
                      days: number;
                      status: string;
                    }) => (
                      <TableRow key={lv._id}>
                        <Td className="capitalize font-medium">{lv.leaveType}</Td>
                        <Td>
                          {formatDate(lv.startDate)} – {formatDate(lv.endDate)}
                        </Td>
                        <Td>{lv.days}</Td>
                        <Td>
                          <Badge variant={statusVariant(lv.status)}>
                            {lv.status}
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
