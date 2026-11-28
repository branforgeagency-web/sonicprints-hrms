"use client";

import * as React from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

interface ReportSummary {
  employeeCount: number;
  payrollTotals: Array<{ _id: string; total: number; count: number }>;
  expenseTotals: Array<{ _id: string; total: number; count: number }>;
  invoiceTotals: Array<{ _id: string; total: number; count: number }>;
  orderTotals: Array<{ _id: string; total: number; count: number }>;
}

export function ReportsClient() {
  const [summary, setSummary] = React.useState<ReportSummary | null>(null);

  React.useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then((d) => setSummary(d))
      .catch(() => {});
  }, []);

  const exports = [
    {
      title: "Employees Directory",
      description: "Complete staff roster, roles, departments, and base salaries.",
      href: "/api/reports?type=employees&format=excel",
    },
    {
      title: "Payroll Register",
      description: "Monthly base pay, allowances, taxes, and net payouts.",
      href: "/api/reports?type=payroll&format=excel",
    },
    {
      title: "Expense Ledger",
      description: "Operational, material, and travel expense claims by status.",
      href: "/api/reports?type=expenses&format=excel",
    },
    {
      title: "Invoices & Billing",
      description: "Client tax invoices, GST totals, and payment status.",
      href: "/api/reports?type=invoices&format=excel",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Reports &amp; Analytics
        </h1>
        <p className="text-sm text-slate-500">
          Live database aggregations and ExcelJS (.xlsx) exports.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {exports.map((ex) => (
          <Card key={ex.title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {ex.title}
              </CardTitle>
              <CardDescription>{ex.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <a
                href={ex.href}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download .xlsx
              </a>
            </CardContent>
          </Card>
        ))}
      </div>

      {summary && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Invoice Summary by Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {summary.invoiceTotals.length === 0 ? (
                <p className="text-slate-500">No invoice data yet.</p>
              ) : (
                summary.invoiceTotals.map((row) => (
                  <div
                    key={row._id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="capitalize font-medium">
                      {row._id} ({row.count})
                    </span>
                    <span className="font-semibold">
                      {formatCurrency(row.total)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Expense Summary by Category</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {summary.expenseTotals.length === 0 ? (
                <p className="text-slate-500">No expense data yet.</p>
              ) : (
                summary.expenseTotals.map((row) => (
                  <div
                    key={row._id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="capitalize font-medium">
                      {row._id} ({row.count})
                    </span>
                    <span className="font-semibold">
                      {formatCurrency(row.total)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
