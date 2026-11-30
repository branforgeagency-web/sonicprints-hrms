import { IndianRupee, Wallet, Printer, CalendarOff } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ManagerDashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getManagerDashboardData();
  const { metrics } = data;

  return (
    <AuthenticatedShell routePath="/dashboard/manager">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manager Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Today&apos;s sales, money due, production orders, and leave queue.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Today's Sales"
            value={formatCurrency(metrics.todaySales.total)}
            subtitle={`${metrics.todaySales.count} entr${metrics.todaySales.count === 1 ? "y" : "ies"}`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Balance Due"
            value={formatCurrency(metrics.balanceDue.total)}
            subtitle={`${metrics.balanceDue.count} unpaid sale${metrics.balanceDue.count === 1 ? "" : "s"}`}
            icon={<Wallet className="h-5 w-5" />}
            accentClass="bg-red-50 text-red-700"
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
              <CardTitle>Recent Sales</CardTitle>
            </CardHeader>
            <CardContent>
              {data.recentSales.length === 0 ? (
                <p className="text-sm text-slate-500">No sales entered yet.</p>
              ) : (
                <DataTableWrapper label="Recent sales">
                  <TableHead>
                    <tr>
                      <Th>SL No</Th>
                      <Th>Customer</Th>
                      <Th>Total</Th>
                      <Th>Balance</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.recentSales.map((s: {
                      _id: string;
                      saleNumber: string;
                      customerName: string;
                      product: string;
                      total: number;
                      balance: number;
                      staffName: string;
                    }) => (
                      <TableRow key={s._id}>
                        <Td className="font-mono text-xs">{s.saleNumber}</Td>
                        <Td>
                          <div className="font-medium">{s.customerName}</div>
                          <div className="text-xs text-slate-500">
                            {s.product} · {s.staffName}
                          </div>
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
        </div>
      </div>
    </AuthenticatedShell>
  );
}
