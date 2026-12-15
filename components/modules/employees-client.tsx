"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Search, Pencil, Trash2, Download } from "lucide-react";
import { employeeCreateSchema } from "@/lib/validations/schemas";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import type { z } from "zod";
import { ListSelect, useLists } from "@/components/ui/list-select";

interface EmployeeRow {
  _id: string;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  department: string;
  designation: string;
  employmentType: string;
  status: "active" | "on-leave" | "terminated" | "resigned";
  joiningDate: string;
  baseSalary?: number;
  allowances?: number;
  bankAccount?: string;
  address?: string;
  emergencyContact?: string;
}

type EmployeeFormValues = z.input<typeof employeeCreateSchema>;

const EMPLOYEE_LISTS = ["department", "designation", "employment-type"] as const;

export function EmployeesClient({
  currentUserRole,
}: {
  currentUserRole: UserRole;
}) {
  const [employees, setEmployees] = React.useState<EmployeeRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EmployeeRow | null>(null);

  const isAdmin = currentUserRole === "admin";
  const canWrite = currentUserRole === "admin" || currentUserRole === "hr";
  const canDelete = currentUserRole === "admin";

  const { lists, reload: reloadLists } = useLists(EMPLOYEE_LISTS);
  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeCreateSchema),
    defaultValues: {
      employeeCode: "",
      name: "",
      email: "",
      password: "",
      phone: "",
      role: "employee",
      department: "Production",
      designation: "Print Operator",
      employmentType: "full-time",
      status: "active",
      joiningDate: new Date().toISOString().slice(0, 10),
      baseSalary: 25000,
      allowances: 0,
      bankAccount: "",
      address: "",
      emergencyContact: "",
    },
  });

  const loadEmployees = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/employees?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setEmployees(data.employees || []);
      else toast.error(data.error || "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  React.useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  function openCreate() {
    setEditing(null);
    form.reset({
      employeeCode: "",
      name: "",
      email: "",
      password: "",
      phone: "",
      role: "employee",
      department: "Production",
      designation: "Print Operator",
      employmentType: "full-time",
      status: "active",
      joiningDate: new Date().toISOString().slice(0, 10),
      baseSalary: 25000,
      allowances: 0,
      bankAccount: "",
      address: "",
      emergencyContact: "",
    });
    setModalOpen(true);
  }

  function openEdit(emp: EmployeeRow) {
    setEditing(emp);
    form.reset({
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: emp.email,
      password: "",
      phone: emp.phone,
      role: emp.role,
      department: emp.department,
      designation: emp.designation,
      employmentType: emp.employmentType,
      status: emp.status,
      joiningDate: emp.joiningDate
        ? new Date(emp.joiningDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      baseSalary: emp.baseSalary ?? 0,
      allowances: emp.allowances ?? 0,
      bankAccount: emp.bankAccount ?? "",
      address: emp.address ?? "",
      emergencyContact: emp.emergencyContact ?? "",
    });
    setModalOpen(true);
  }

  async function onSubmit(values: EmployeeFormValues) {
    const payload: Partial<EmployeeFormValues> = { ...values };
    if (!payload.password) delete payload.password;
    if (editing && !payload.employeeCode) delete payload.employeeCode;
    if (!isAdmin) {
      // HR cannot view compensation/bank details, so never send them on edit.
      delete payload.bankAccount;
      if (editing) {
        delete payload.baseSalary;
        delete payload.allowances;
      }
    }

    const url = editing ? `/api/employees/${editing._id}` : "/api/employees";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to save employee");
      return;
    }
    toast.success(editing ? "Employee updated" : "Employee created");
    setModalOpen(false);
    loadEmployees();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this employee permanently?")) return;
    const res = await fetch(`/api/employees/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to delete");
      return;
    }
    toast.success("Employee deleted");
    loadEmployees();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Employee Directory
          </h1>
          <p className="text-sm text-slate-500">
            Manage staff profiles, roles, departments, and compensation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <a
              href="/api/reports?type=employees&format=excel"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </a>
          )}
          {canWrite && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      <search className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by name, email, code, or designation..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="on-leave">On Leave</option>
          <option value="resigned">Resigned</option>
          <option value="terminated">Terminated</option>
        </Select>
      </search>

      <DataTableWrapper label="Employees directory">
        <TableHead>
          <tr>
            <Th>Code</Th>
            <Th>Name</Th>
            <Th>Department</Th>
            <Th>Role</Th>
            {isAdmin && <Th>Base Salary</Th>}
            <Th>Joined</Th>
            <Th>Status</Th>
            {canWrite && <Th className="text-right">Actions</Th>}
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-slate-500">
                Loading employees...
              </Td>
            </TableRow>
          ) : employees.length === 0 ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-slate-500">
                No employees found.
              </Td>
            </TableRow>
          ) : (
            employees.map((emp) => (
              <TableRow key={emp._id}>
                <Td className="font-mono text-xs font-medium">{emp.employeeCode}</Td>
                <Td>
                  <div className="font-medium text-slate-900">{emp.name}</div>
                  <div className="text-xs text-slate-500">{emp.email}</div>
                </Td>
                <Td>
                  <div>{emp.department}</div>
                  <div className="text-xs text-slate-500">{emp.designation}</div>
                </Td>
                <Td className="uppercase text-xs font-semibold text-slate-700">
                  {emp.role}
                </Td>
                {isAdmin && <Td>{formatCurrency(emp.baseSalary ?? 0)}</Td>}
                <Td>{formatDate(emp.joiningDate)}</Td>
                <Td>
                  <Badge variant={statusVariant(emp.status)}>{emp.status}</Badge>
                </Td>
                {canWrite && (
                  <Td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(emp)}
                        aria-label={`Edit ${emp.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(emp._id)}
                          aria-label={`Delete ${emp.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </div>
                  </Td>
                )}
              </TableRow>
            ))
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Employee" : "Add New Employee"}
        description="Configure employee profile, role permissions, and compensation."
      >
        <form
          onSubmit={form.handleSubmit(onSubmit, (errors) => {
            const first = Object.values(errors)[0];
            toast.error(
              (first && typeof first.message === "string" && first.message) ||
                "Please check the highlighted fields"
            );
          })}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-code">Employee Code</Label>
              <Input
                id="emp-code"
                placeholder={editing ? "" : "Auto-generated if blank"}
                {...form.register("employeeCode")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-name">Full Name</Label>
              <Input id="emp-name" {...form.register("name")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-email">Email</Label>
              <Input id="emp-email" type="email" {...form.register("email")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-phone">Phone</Label>
              <Input id="emp-phone" {...form.register("phone")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-role">System Role</Label>
              <Select id="emp-role" {...form.register("role")}>
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
                {(isAdmin || editing?.role === "hr") && <option value="hr">HR</option>}
                {isAdmin && <option value="admin">Admin</option>}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-status">Status</Label>
              <Select id="emp-status" {...form.register("status")}>
                <option value="active">Active</option>
                <option value="on-leave">On Leave</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-dept">Department</Label>
              <ListSelect
                id="emp-dept"
                kind="department"
                required
                value={form.watch("department") ?? ""}
                list={lists.department}
                onAdded={reloadLists}
                onChange={(v) => form.setValue("department", v, { shouldValidate: true, shouldDirty: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-desig">Designation</Label>
              <ListSelect
                id="emp-desig"
                kind="designation"
                required
                value={form.watch("designation") ?? ""}
                list={lists.designation}
                onAdded={reloadLists}
                onChange={(v) => form.setValue("designation", v, { shouldValidate: true, shouldDirty: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-type">Employment Type</Label>
              <ListSelect
                id="emp-type"
                kind="employment-type"
                value={form.watch("employmentType") ?? "full-time"}
                list={lists["employment-type"]}
                onAdded={reloadLists}
                onChange={(v) => form.setValue("employmentType", v, { shouldValidate: true, shouldDirty: true })}
              />
            </div>
            {(isAdmin || !editing) && (
            <>
            <div className="space-y-1.5">
              <Label htmlFor="emp-salary">Base Salary (INR)</Label>
              <Input
                id="emp-salary"
                type="number"
                {...form.register("baseSalary", { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-allow">Allowances (INR)</Label>
              <Input
                id="emp-allow"
                type="number"
                {...form.register("allowances", { valueAsNumber: true })}
              />
            </div>
            </>
            )}
            {isAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="emp-bank">Bank Account</Label>
                <Input id="emp-bank" {...form.register("bankAccount")} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="emp-emergency">Emergency Contact</Label>
              <Input id="emp-emergency" {...form.register("emergencyContact")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="emp-address">Address</Label>
              <Input id="emp-address" {...form.register("address")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-join">Joining Date</Label>
              <Input id="emp-join" type="date" {...form.register("joiningDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-pass">
                {editing ? "Reset Password (optional)" : "Initial Password"}
              </Label>
              <Input
                id="emp-pass"
                type="password"
                placeholder={editing ? "Leave blank to keep" : "Min 6 characters"}
                {...form.register("password")}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving..." : "Save Employee"}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
