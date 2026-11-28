import { Users, Clock, CalendarOff, UserCheck } from "lucide-react";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { DepartmentChart } from "@/components/charts/dashboard-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusVariant } from "@/components/ui/badge";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { getHrDashboardData } from "@/services/dashboard.service";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HrDashboardPage() {
  const data = await getHrDashboardData();
  const { metrics } = data;

  return (
    <AuthenticatedShell routePath="/dashboard/hr">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            HR Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Workforce headcount, daily attendance, leave requests, and payroll cycle overview.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Workforce"
            value={metrics.totalEmployees}
            icon={<Users className="h-5 w-5" />}
          />
          <StatCard
            title="Active Employees"
            value={metrics.activeEmployees}
            icon={<UserCheck className="h-5 w-5" />}
            accentClass="bg-emerald-50 text-emerald-600"
          />
          <StatCard
            title="Checked In Today"
            value={metrics.presentToday}
            icon={<Clock className="h-5 w-5" />}
            accentClass="bg-blue-50 text-blue-600"
          />
          <StatCard
            title="Pending Leaves"
            value={metrics.pendingLeaveCount}
            subtitle={`${metrics.onLeaveEmployees} currently on leave`}
            icon={<CalendarOff className="h-5 w-5" />}
            accentClass="bg-amber-50 text-amber-600"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <DepartmentChart data={data.departmentDistribution} />

          <Card>
            <CardHeader>
              <CardTitle>Pending Leave Requests</CardTitle>
            </CardHeader>
            <CardContent>
              {data.pendingLeaves.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No pending leave requests to review.
                </p>
              ) : (
                <DataTableWrapper label="Pending leave requests">
                  <TableHead>
                    <tr>
                      <Th>Employee</Th>
                      <Th>Type</Th>
                      <Th>Dates</Th>
                      <Th>Days</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.pendingLeaves.map((lv: {
                      _id: string;
                      leaveType: string;
                      startDate: string;
                      endDate: string;
                      days: number;
                      status: string;
                      employee?: { name?: string; department?: string };
                    }) => (
                      <TableRow key={lv._id}>
                        <Td className="font-medium">
                          {lv.employee?.name || "—"}
                        </Td>
                        <Td className="capitalize">{lv.leaveType}</Td>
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
