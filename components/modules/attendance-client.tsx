"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  Plus,
  Users,
} from "lucide-react";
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
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import { RowDeleteButton } from "@/components/ui/row-delete-button";

interface AttendanceRecord {
  _id: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  totalHours: number;
  status: string;
  notes: string;
  employee?: {
    _id: string;
    name: string;
    employeeCode: string;
    department: string;
  };
}

type ViewMode = "by-date" | "by-employee";
type PeriodPreset = "today" | "this-month" | "last-month" | "custom";

function ymdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMonthBounds(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${ym}-01`,
    end: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

function summarizeRecords(list: AttendanceRecord[]) {
  const counts = {
    total: list.length,
    present: 0,
    late: 0,
    remote: 0,
    halfDay: 0,
    absent: 0,
    hours: 0,
  };
  for (const r of list) {
    if (r.status === "present") counts.present += 1;
    else if (r.status === "late") counts.late += 1;
    else if (r.status === "remote") counts.remote += 1;
    else if (r.status === "half-day") counts.halfDay += 1;
    else if (r.status === "absent") counts.absent += 1;
    counts.hours += r.totalHours || 0;
  }
  counts.hours = Math.round(counts.hours * 100) / 100;
  return counts;
}

export function AttendanceClient({
  currentUserRole,
  employees,
}: {
  currentUserRole: UserRole;
  employees: Array<{ _id: string; name: string; employeeCode: string; department?: string }>;
}) {
  const now = React.useMemo(() => new Date(), []);
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [viewMode, setViewMode] = React.useState<ViewMode>("by-date");
  const [period, setPeriod] = React.useState<PeriodPreset>("this-month");
  const [selectedMonth, setSelectedMonth] = React.useState(currentYm);
  const [startDate, setStartDate] = React.useState(`${currentYm}-01`);
  const [endDate, setEndDate] = React.useState(() => ymdLocal(now));
  const [selectedEmployee, setSelectedEmployee] = React.useState("all");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [collapsedKeys, setCollapsedKeys] = React.useState<Record<string, boolean>>({});

  const [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [manualForm, setManualForm] = React.useState({
    employeeId: employees[0]?._id || "",
    date: ymdLocal(now),
    status: "present",
    checkIn: "09:30",
    checkOut: "18:00",
    notes: "",
  });

  const canManage = ["admin", "hr", "manager"].includes(currentUserRole);
  const canDelete = ["admin", "hr"].includes(currentUserRole);

  function applyPreset(next: PeriodPreset) {
    const d = new Date();
    setPeriod(next);
    if (next === "today") {
      const t = ymdLocal(d);
      setStartDate(t);
      setEndDate(t);
    } else if (next === "this-month") {
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      setSelectedMonth(ym);
      setStartDate(`${ym}-01`);
      setEndDate(ymdLocal(d));
    } else if (next === "last-month") {
      const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const ym = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`;
      const bounds = getMonthBounds(ym);
      setSelectedMonth(ym);
      setStartDate(bounds.start);
      setEndDate(bounds.end);
    }
  }

  function handleMonthChange(ym: string) {
    setSelectedMonth(ym);
    if (!ym) return;
    setPeriod("custom");
    const bounds = getMonthBounds(ym);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  }

  const loadAttendance = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (canManage && selectedEmployee !== "all") params.set("employeeId", selectedEmployee);
      if (selectedStatus !== "all") params.set("status", selectedStatus);

      const res = await fetch(`/api/attendance?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setRecords(data.records || []);
    } finally {
      setLoading(false);
    }
  }, [canManage, endDate, selectedEmployee, selectedStatus, startDate]);

  React.useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  async function handleQuick(action: "check-in" | "check-out") {
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Action failed");
      return;
    }
    toast.success(action === "check-in" ? "Checked in" : "Checked out");
    loadAttendance();
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "manual", ...manualForm }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to record attendance");
      return;
    }
    toast.success("Attendance recorded");
    setModalOpen(false);
    loadAttendance();
  }

  const overallSummary = React.useMemo(() => summarizeRecords(records), [records]);

  // Group records by date (YYYY-MM-DD)
  const groupedByDate = React.useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const rec of records) {
      const key = String(rec.date).slice(0, 10);
      const bucket = map.get(key);
      if (bucket) bucket.push(rec);
      else map.set(key, [rec]);
    }
    return Array.from(map.entries()).map(([dateKey, items]) => ({
      key: dateKey,
      label: formatDate(dateKey),
      summary: summarizeRecords(items),
      items,
    }));
  }, [records]);

  // Group records by employee
  const groupedByEmployee = React.useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        code: string;
        department: string;
        items: AttendanceRecord[];
      }
    >();
    for (const rec of records) {
      const empId = rec.employee?._id || "unknown";
      const existing = map.get(empId);
      if (existing) {
        existing.items.push(rec);
      } else {
        map.set(empId, {
          key: empId,
          name: rec.employee?.name || "Unknown Employee",
          code: rec.employee?.employeeCode || "",
          department: rec.employee?.department || "",
          items: [rec],
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({
        ...g,
        summary: summarizeRecords(g.items),
      }));
  }, [records]);

  const toggleGroup = (key: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Tracking
          </h1>
          <p className="text-sm text-slate-500">
            Daily check-in/check-out logs segregated by date/month and by employee.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => handleQuick("check-in")}>
            <LogIn className="h-4 w-4" />
            Check In
          </Button>
          <Button variant="outline" onClick={() => handleQuick("check-out")}>
            <LogOut className="h-4 w-4" />
            Check Out
          </Button>
          {canManage && (
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Manual Entry
            </Button>
          )}
        </div>
      </div>

      {/* Segregation tabs & filters */}
      <div className="space-y-4 rounded-2xl border border-[#e5e2dc] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#f3f1ec] p-1">
            <button
              type="button"
              onClick={() => setViewMode("by-date")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                viewMode === "by-date"
                  ? "bg-[#0d1f14] text-white shadow-xs"
                  : "text-[#5c665e] hover:text-[#0d1f14]"
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              By Date / Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("by-employee")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                viewMode === "by-employee"
                  ? "bg-[#0d1f14] text-white shadow-xs"
                  : "text-[#5c665e] hover:text-[#0d1f14]"
              )}
            >
              <Users className="h-3.5 w-3.5" />
              By Employee
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "today", label: "Today" },
                { id: "this-month", label: "This Month" },
                { id: "last-month", label: "Last Month" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={cn(
                  "cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                  period === p.id
                    ? "border-[#b85a14] bg-[#fdf3eb] text-[#b85a14]"
                    : "border-[#e5e2dc] bg-white text-[#5c665e] hover:text-[#0d1f14]"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="att-month" className="text-xs text-[#5c665e]">
              Month
            </Label>
            <Input
              id="att-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="att-from" className="text-xs text-[#5c665e]">
              From Date
            </Label>
            <Input
              id="att-from"
              type="date"
              value={startDate}
              onChange={(e) => {
                setPeriod("custom");
                setStartDate(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="att-to" className="text-xs text-[#5c665e]">
              To Date
            </Label>
            <Input
              id="att-to"
              type="date"
              value={endDate}
              onChange={(e) => {
                setPeriod("custom");
                setEndDate(e.target.value);
              }}
            />
          </div>
          {canManage && (
            <div className="space-y-1">
              <Label htmlFor="att-filter-emp" className="text-xs text-[#5c665e]">
                Employee
              </Label>
              <Select
                id="att-filter-emp"
                value={selectedEmployee}
                onChange={(e) => setSelectedEmployee(e.target.value)}
              >
                <option value="all">All Employees</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.name} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="att-filter-status" className="text-xs text-[#5c665e]">
              Status
            </Label>
            <Select
              id="att-filter-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="remote">Remote</option>
              <option value="half-day">Half Day</option>
              <option value="absent">Absent</option>
            </Select>
          </div>
        </div>

        {/* Summary strip */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#f0ede6] pt-3 text-xs">
          <span className="rounded-lg bg-[#f3f1ec] px-2.5 py-1 font-medium text-[#0d1f14]">
            Logs: {overallSummary.total}
          </span>
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
            Present: {overallSummary.present}
          </span>
          <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
            Late: {overallSummary.late}
          </span>
          <span className="rounded-lg bg-sky-50 px-2.5 py-1 font-medium text-sky-700">
            Remote: {overallSummary.remote}
          </span>
          <span className="rounded-lg bg-orange-50 px-2.5 py-1 font-medium text-orange-700">
            Half Day: {overallSummary.halfDay}
          </span>
          <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-medium text-rose-700">
            Absent: {overallSummary.absent}
          </span>
          <span className="ml-auto font-semibold text-[#0d1f14]">
            Total Hours: {overallSummary.hours} hrs
          </span>
        </div>
      </div>

      {/* Segregated Content */}
      {loading ? (
        <div className="rounded-2xl border border-[#e5e2dc] bg-white py-12 text-center text-sm text-slate-500">
          Loading attendance records...
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e2dc] bg-white py-12 text-center text-sm text-slate-500">
          No attendance records found for the selected filters.
        </div>
      ) : viewMode === "by-date" ? (
        <div className="space-y-4">
          {groupedByDate.map((group) => {
            const collapsed = Boolean(collapsedKeys[`d:${group.key}`]);
            return (
              <div
                key={group.key}
                className="overflow-hidden rounded-2xl border border-[#e5e2dc] bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(`d:${group.key}`)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-[#e5e2dc] bg-[#faf9f6] px-5 py-3 text-left transition hover:bg-[#f3f1ec]"
                >
                  <div className="flex items-center gap-2">
                    {collapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#5c665e]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#5c665e]" />
                    )}
                    <span className="font-semibold text-[#0d1f14]">{group.label}</span>
                    <span className="text-xs text-[#5c665e]">
                      ({group.summary.total} record{group.summary.total === 1 ? "" : "s"})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {group.summary.present > 0 && (
                      <Badge variant="success">Present {group.summary.present}</Badge>
                    )}
                    {group.summary.late > 0 && (
                      <Badge variant="warning">Late {group.summary.late}</Badge>
                    )}
                    {group.summary.remote > 0 && (
                      <Badge variant="secondary">Remote {group.summary.remote}</Badge>
                    )}
                    {group.summary.halfDay > 0 && (
                      <Badge variant="warning">Half Day {group.summary.halfDay}</Badge>
                    )}
                    {group.summary.absent > 0 && (
                      <Badge variant="destructive">Absent {group.summary.absent}</Badge>
                    )}
                  </div>
                </button>
                {!collapsed && (
                  <DataTableWrapper label={`Attendance on ${group.label}`}>
                    <TableHead>
                      <tr>
                        <Th>Employee</Th>
                        <Th>Check In</Th>
                        <Th>Check Out</Th>
                        <Th>Hours</Th>
                        <Th>Status</Th>
                        {canDelete && <Th className="w-12" aria-label="Delete" />}
                      </tr>
                    </TableHead>
                    <tbody>
                      {group.items.map((rec) => (
                        <TableRow key={rec._id}>
                          <Td>
                            <div className="font-medium">{rec.employee?.name || "—"}</div>
                            <div className="text-xs text-slate-500">
                              {rec.employee?.employeeCode} · {rec.employee?.department}
                            </div>
                          </Td>
                          <Td>{rec.checkIn ? formatDateTime(rec.checkIn) : "—"}</Td>
                          <Td>{rec.checkOut ? formatDateTime(rec.checkOut) : "—"}</Td>
                          <Td>{rec.totalHours ? `${rec.totalHours} hrs` : "—"}</Td>
                          <Td>
                            <Badge variant={statusVariant(rec.status)}>{rec.status}</Badge>
                          </Td>
                          {canDelete && (
                            <Td className="text-right">
                              <RowDeleteButton
                                url={`/api/attendance/${rec._id}`}
                                label={`attendance of ${rec.employee?.name ?? "employee"} on ${formatDate(rec.date)}`}
                                onDeleted={loadAttendance}
                              />
                            </Td>
                          )}
                        </TableRow>
                      ))}
                    </tbody>
                  </DataTableWrapper>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByEmployee.map((group) => {
            const collapsed = Boolean(collapsedKeys[`e:${group.key}`]);
            return (
              <div
                key={group.key}
                className="overflow-hidden rounded-2xl border border-[#e5e2dc] bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(`e:${group.key}`)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-[#e5e2dc] bg-[#faf9f6] px-5 py-3 text-left transition hover:bg-[#f3f1ec]"
                >
                  <div className="flex items-center gap-2">
                    {collapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#5c665e]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#5c665e]" />
                    )}
                    <div>
                      <span className="font-semibold text-[#0d1f14]">{group.name}</span>
                      {(group.code || group.department) && (
                        <span className="ml-2 text-xs text-[#5c665e]">
                          {[group.code, group.department].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="secondary">{group.summary.total} days</Badge>
                    {group.summary.present > 0 && (
                      <Badge variant="success">Present {group.summary.present}</Badge>
                    )}
                    {group.summary.late > 0 && (
                      <Badge variant="warning">Late {group.summary.late}</Badge>
                    )}
                    {group.summary.remote > 0 && (
                      <Badge variant="secondary">Remote {group.summary.remote}</Badge>
                    )}
                    {group.summary.halfDay > 0 && (
                      <Badge variant="warning">Half Day {group.summary.halfDay}</Badge>
                    )}
                    {group.summary.absent > 0 && (
                      <Badge variant="destructive">Absent {group.summary.absent}</Badge>
                    )}
                    <span className="ml-1 font-semibold text-[#0d1f14]">
                      {group.summary.hours} hrs
                    </span>
                  </div>
                </button>
                {!collapsed && (
                  <DataTableWrapper label={`Attendance for ${group.name}`}>
                    <TableHead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Check In</Th>
                        <Th>Check Out</Th>
                        <Th>Hours</Th>
                        <Th>Status</Th>
                        {canDelete && <Th className="w-12" aria-label="Delete" />}
                      </tr>
                    </TableHead>
                    <tbody>
                      {group.items.map((rec) => (
                        <TableRow key={rec._id}>
                          <Td className="font-medium">{formatDate(rec.date)}</Td>
                          <Td>{rec.checkIn ? formatDateTime(rec.checkIn) : "—"}</Td>
                          <Td>{rec.checkOut ? formatDateTime(rec.checkOut) : "—"}</Td>
                          <Td>{rec.totalHours ? `${rec.totalHours} hrs` : "—"}</Td>
                          <Td>
                            <Badge variant={statusVariant(rec.status)}>{rec.status}</Badge>
                          </Td>
                          {canDelete && (
                            <Td className="text-right">
                              <RowDeleteButton
                                url={`/api/attendance/${rec._id}`}
                                label={`attendance of ${group.name} on ${formatDate(rec.date)}`}
                                onDeleted={loadAttendance}
                              />
                            </Td>
                          )}
                        </TableRow>
                      ))}
                    </tbody>
                  </DataTableWrapper>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Manual Attendance Entry"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="att-emp">Employee</Label>
            <Select
              id="att-emp"
              value={manualForm.employeeId}
              onChange={(e) =>
                setManualForm({ ...manualForm, employeeId: e.target.value })
              }
            >
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name} ({e.employeeCode})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="att-date">Date</Label>
              <Input
                id="att-date"
                type="date"
                value={manualForm.date}
                onChange={(e) =>
                  setManualForm({ ...manualForm, date: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="att-status">Status</Label>
              <Select
                id="att-status"
                value={manualForm.status}
                onChange={(e) =>
                  setManualForm({ ...manualForm, status: e.target.value })
                }
              >
                <option value="present">Present</option>
                <option value="remote">Remote</option>
                <option value="late">Late</option>
                <option value="half-day">Half Day</option>
                <option value="absent">Absent</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="att-in">Check In Time</Label>
              <Input
                id="att-in"
                type="time"
                value={manualForm.checkIn}
                onChange={(e) =>
                  setManualForm({ ...manualForm, checkIn: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="att-out">Check Out Time</Label>
              <Input
                id="att-out"
                type="time"
                value={manualForm.checkOut}
                onChange={(e) =>
                  setManualForm({ ...manualForm, checkOut: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Record</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
