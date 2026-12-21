import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { AdminKpiGrid } from "@/components/dashboard/admin-kpi-grid";
import { LowStockCard } from "@/components/dashboard/low-stock-card";
import { AdminReportBar } from "@/components/dashboard/admin-report-bar";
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
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Admin Executive Dashboard
            </h1>
            <p className="text-sm text-slate-500">
              Real-time workforce, production orders, sales, and financial overview.
            </p>
          </div>
          <AdminReportBar />
        </div>

        <AdminKpiGrid monthLabel={data.monthLabel} metrics={metrics} />

        <div className="grid gap-6 lg:grid-cols-2">
          <CashflowChart data={data.cashflow} />
          <DepartmentChart data={data.departmentDistribution} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Daily Sales</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentSales.length === 0 ? (
              <p className="text-sm text-slate-500">No daily sales recorded yet.</p>
            ) : (
              <DataTableWrapper label="Recent daily sales">
                <TableHead>
                  <tr>
                    <Th>SL #</Th>
                    <Th>Date</Th>
                    <Th>Customer</Th>
                    <Th>Product</Th>
                    <Th>Qty</Th>
                    <Th>Total</Th>
                    <Th>Paid</Th>
                    <Th>Balance</Th>
                  </tr>
                </TableHead>
                <tbody>
                  {data.recentSales.map((s: {
                    _id: string;
                    saleNumber: string;
                    date: string;
                    customerName: string;
                    product: string;
                    qty: number;
                    total: number;
                    paid: number;
                    balance: number;
                  }) => (
                    <TableRow key={s._id}>
                      <Td className="font-medium">{s.saleNumber}</Td>
                      <Td>{formatDate(s.date)}</Td>
                      <Td>{s.customerName}</Td>
                      <Td>{s.product}</Td>
                      <Td>{s.qty}</Td>
                      <Td>{formatCurrency(s.total)}</Td>
                      <Td>{formatCurrency(s.paid)}</Td>
                      <Td className={s.balance > 0 ? "font-medium text-amber-700" : "text-emerald-700"}>
                        {formatCurrency(s.balance)}
                      </Td>
                    </TableRow>
                  ))}
                </tbody>
              </DataTableWrapper>
            )}
          </CardContent>
        </Card>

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
