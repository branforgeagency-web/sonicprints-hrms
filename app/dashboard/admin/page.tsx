import {
  Users,
  Clock,
  CalendarOff,
  Building2,
  Printer,
  ShoppingBag,
  Receipt,
  IndianRupee,
  AlertTriangle,
} from "lucide-react";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { LowStockCard } from "@/components/dashboard/low-stock-card";
import { CashflowChart, DepartmentChart } from "@/components/charts/dashboard-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusVariant } from "@/components/ui/badge";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { getAdminDashboardData } from "@/services/dashboard.service";
import { formatCurrency, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const data = await getAdminDashboardData();
  const { metrics } = data;

  return (
    <AuthenticatedShell routePath="/dashboard/admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Admin Executive Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Real-time workforce, production orders, sales, and financial overview.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Employees"
            value={metrics.totalEmployees}
            subtitle={`${metrics.activeEmployees} active`}
            icon={<Users className="h-5 w-5" />}
          />
          <StatCard
            title="Present Today"
            value={metrics.presentToday}
            subtitle={`${metrics.pendingLeaves} pending leave requests`}
            icon={<Clock className="h-5 w-5" />}
            accentClass="bg-emerald-50 text-emerald-600"
          />
          <StatCard
            title="Active Orders"
            value={metrics.activeOrders}
            subtitle={`${metrics.totalClients} active clients`}
            icon={<Printer className="h-5 w-5" />}
            accentClass="bg-[#eef3ef] text-[#0d1f14]"
          />
          <StatCard
            title="Paid Revenue"
            value={formatCurrency(metrics.totalRevenue)}
            subtitle={`${metrics.overdueInvoices} overdue invoices`}
            icon={<IndianRupee className="h-5 w-5" />}
            accentClass="bg-[#fdf3eb] text-[#b85a14]"
          />
        </div>

        <LowStockCard />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Today's Sales"
            value={formatCurrency(metrics.todaySales.total)}
            subtitle={`${metrics.todaySales.count} entr${metrics.todaySales.count === 1 ? "y" : "ies"} in Daily Sales`}
            icon={<ShoppingBag className="h-5 w-5" />}
          />
          <StatCard
            title="Pending Leave Approvals"
            value={metrics.pendingLeaves}
            icon={<CalendarOff className="h-5 w-5" />}
            accentClass="bg-amber-50 text-amber-600"
          />
          <StatCard
            title="Pending Expense Claims"
            value={metrics.pendingExpenses}
            icon={<Receipt className="h-5 w-5" />}
            accentClass="bg-rose-50 text-rose-600"
          />
          <StatCard
            title="Low Stock Alerts"
            value={metrics.lowStockCount}
            subtitle="Items at or below threshold"
            icon={<AlertTriangle className="h-5 w-5" />}
            accentClass="bg-amber-50 text-amber-700"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <CashflowChart data={data.cashflow} />
          <DepartmentChart data={data.departmentDistribution} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Print Orders</CardTitle>
            </CardHeader>
            <CardContent>
              {data.recentOrders.length === 0 ? (
                <p className="text-sm text-slate-500">No print orders recorded yet.</p>
              ) : (
                <DataTableWrapper label="Recent print orders">
                  <TableHead>
                    <tr>
                      <Th>Order #</Th>
                      <Th>Client</Th>
                      <Th>Total</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.recentOrders.map((order: {
                      _id: string;
                      orderNumber: string;
                      totalAmount: number;
                      status: string;
                      client?: { company?: string; name?: string };
                    }) => (
                      <TableRow key={order._id}>
                        <Td className="font-medium">{order.orderNumber}</Td>
                        <Td>{order.client?.company || order.client?.name || "—"}</Td>
                        <Td>{formatCurrency(order.totalAmount)}</Td>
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
              <CardTitle>Recent Invoices</CardTitle>
            </CardHeader>
            <CardContent>
              {data.recentInvoices.length === 0 ? (
                <p className="text-sm text-slate-500">No invoices created yet.</p>
              ) : (
                <DataTableWrapper label="Recent invoices">
                  <TableHead>
                    <tr>
                      <Th>Invoice #</Th>
                      <Th>Client</Th>
                      <Th>Due Date</Th>
                      <Th>Amount</Th>
                      <Th>Status</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {data.recentInvoices.map((inv: {
                      _id: string;
                      invoiceNumber: string;
                      dueDate: string;
                      totalAmount: number;
                      status: string;
                      client?: { company?: string; name?: string };
                    }) => (
                      <TableRow key={inv._id}>
                        <Td className="font-medium">{inv.invoiceNumber}</Td>
                        <Td>{inv.client?.company || inv.client?.name || "—"}</Td>
                        <Td>{formatDate(inv.dueDate)}</Td>
                        <Td>{formatCurrency(inv.totalAmount)}</Td>
                        <Td>
                          <Badge variant={statusVariant(inv.status)}>
                            {inv.status}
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
