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
import { formatCurrency, formatDate } from "@/lib/utils";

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
            Your daily attendance, recent sales, and leave requests.
          </p>
        </div>

        <QuickAttendanceCard todayAttendance={data.todayAttendance} />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>My Recent Sales</CardTitle>
            </CardHeader>
            <CardContent>
              {data.mySales.length === 0 ? (
                <p className="text-sm text-[#5c665e]">No sales entered by you yet.</p>
              ) : (
                <DataTableWrapper label="My recent sales">
                  <TableHead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Customer</Th>
                      <Th>Total</Th>
                      <Th>Balance</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.mySales.map((s: {
                      _id: string;
                      date: string;
                      customerName: string;
                      product: string;
                      total: number;
                      balance: number;
                    }) => (
                      <TableRow key={s._id}>
                        <Td>{formatDate(s.date)}</Td>
                        <Td>
                          <div className="font-medium">{s.customerName}</div>
                          <div className="text-xs text-[#5c665e]">{s.product}</div>
                        </Td>
                        <Td>{formatCurrency(s.total)}</Td>
                        <Td>
                          {s.balance > 0 ? (
                            <Badge variant="destructive">{formatCurrency(s.balance)}</Badge>
                          ) : (
                            <Badge variant="success">Paid</Badge>
                          )}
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
