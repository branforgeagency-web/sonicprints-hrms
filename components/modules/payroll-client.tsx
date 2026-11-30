"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, FileDown, Download, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge, statusVariant } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import {
  DataTableWrapper,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";
import { downloadPayslipPDF } from "@/lib/utils/pdf";
import type { UserRole } from "@/lib/permissions/roles";
import { RowDeleteButton } from "@/components/ui/row-delete-button";

interface PayrollRow {
  _id: string;
  month: number;
  year: number;
  baseSalary: number;
  allowances: number;
  bonus: number;
  deductions: number;
  taxAmount: number;
  netSalary: number;
  workingDays: number;
  presentDays: number;
  status: "draft" | "processed" | "paid";
  employee?: {
    _id: string;
    name: string;
    employeeCode: string;
    department: string;
    designation: string;
    email: string;
  };
}

export function PayrollClient({ currentUserRole }: { currentUserRole: UserRole }) {
  const [payrolls, setPayrolls] = React.useState<PayrollRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const now = new Date();
  const [genForm, setGenForm] = React.useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    bonus: 0,
    deductions: 0,
    taxRate: 10,
  });

  const canManage = currentUserRole === "admin" || currentUserRole === "hr";

  const loadPayroll = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payroll");
      const data = await res.json();
      if (res.ok) setPayrolls(data.payrolls || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(genForm),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Payroll generation failed");
      return;
    }
    toast.success(`Generated payroll for ${data.payrolls.length} employees`);
    if (data.skipped?.length) {
      toast.info(
        `${data.skipped.length} employee(s) skipped because their payroll is already processed or paid.`
      );
    }
    setModalOpen(false);
    loadPayroll();
  }

  async function markPaid(id: string) {
    const res = await fetch(`/api/payroll/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "paid" }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Update failed");
      return;
    }
    toast.success("Marked as paid");
    loadPayroll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Payroll &amp; Payslips
          </h1>
          <p className="text-sm text-slate-500">
            Monthly salary calculation, tax deductions, and downloadable PDF payslips.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <>
              <a
                href="/api/reports?type=payroll&format=excel"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Export Excel
              </a>
              <Button onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Generate Payroll
              </Button>
            </>
          )}
        </div>
      </div>

      <DataTableWrapper label="Payroll records">
        <TableHead>
          <tr>
            <Th>Employee</Th>
            <Th>Period</Th>
            <Th>Base + Allow</Th>
            <Th>Tax / Deduct</Th>
            <Th>Net Salary</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                Loading payroll records...
              </Td>
            </TableRow>
          ) : payrolls.length === 0 ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                No payroll records generated yet.
              </Td>
            </TableRow>
          ) : (
            payrolls.map((p) => (
              <TableRow key={p._id}>
                <Td>
                  <div className="font-medium">{p.employee?.name || "—"}</div>
                  <div className="text-xs text-slate-500">
                    {p.employee?.employeeCode} · {p.presentDays}/{p.workingDays} days
                  </div>
                </Td>
                <Td className="font-medium">
                  {p.month}/{p.year}
                </Td>
                <Td>{formatCurrency(p.baseSalary + p.allowances + p.bonus)}</Td>
                <Td className="text-red-600">
                  -{formatCurrency(p.taxAmount + p.deductions)}
                </Td>
                <Td className="font-semibold">{formatCurrency(p.netSalary)}</Td>
                <Td>
                  <Badge variant={statusVariant(p.status)}>{p.status}</Badge>
                </Td>
                <Td className="text-right">
                  <div className="inline-flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadPayslipPDF(p)}
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Payslip PDF
                    </Button>
                    {canManage && p.status !== "paid" && (
                      <Button size="sm" onClick={() => markPaid(p._id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </Button>
                    )}
                    {currentUserRole === "admin" && (
                      <RowDeleteButton
                        url={`/api/payroll/${p._id}`}
                        label={`payroll of ${p.employee?.name ?? "employee"} (${p.month}/${p.year})`}
                        extraWarning={p.status === "paid" ? "This salary is already marked PAID." : undefined}
                        onDeleted={loadPayroll}
                      />
                    )}
                  </div>
                </Td>
              </TableRow>
            ))
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Monthly Payroll"
        description="Calculates salaries for all active employees using base salary, allowances, and attendance."
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-month">Month</Label>
              <Select
                id="pay-month"
                value={genForm.month}
                onChange={(e) =>
                  setGenForm({ ...genForm, month: Number(e.target.value) })
                }
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2026, m - 1).toLocaleString("en-IN", { month: "long" })}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-year">Year</Label>
              <Input
                id="pay-year"
                type="number"
                value={genForm.year}
                onChange={(e) =>
                  setGenForm({ ...genForm, year: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-tax">Tax Rate (%)</Label>
              <Input
                id="pay-tax"
                type="number"
                value={genForm.taxRate}
                onChange={(e) =>
                  setGenForm({ ...genForm, taxRate: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-bonus">Bonus (INR)</Label>
              <Input
                id="pay-bonus"
                type="number"
                value={genForm.bonus}
                onChange={(e) =>
                  setGenForm({ ...genForm, bonus: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Generate</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
