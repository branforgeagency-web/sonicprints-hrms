"use client";

import * as React from "react";
import { toast } from "sonner";
import { LogIn, LogOut, Plus } from "lucide-react";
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
import { formatDate, formatDateTime } from "@/lib/utils";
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

export function AttendanceClient({
  currentUserRole,
  employees,
}: {
  currentUserRole: UserRole;
  employees: Array<{ _id: string; name: string; employeeCode: string }>;
}) {
  const [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [manualForm, setManualForm] = React.useState({
    employeeId: employees[0]?._id || "",
    date: new Date().toISOString().slice(0, 10),
    status: "present",
    checkIn: "09:30",
    checkOut: "18:00",
    notes: "",
  });

  const canManage = ["admin", "hr", "manager"].includes(currentUserRole);
  const canDelete = ["admin", "hr"].includes(currentUserRole);

  const loadAttendance = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/attendance");
      const data = await res.json();
      if (res.ok) setRecords(data.records || []);
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Tracking
          </h1>
          <p className="text-sm text-slate-500">
            Daily check-in/check-out logs and shift hours.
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

      <DataTableWrapper label="Attendance log">
        <TableHead>
          <tr>
            <Th>Date</Th>
            <Th>Employee</Th>
            <Th>Check In</Th>
            <Th>Check Out</Th>
            <Th>Hours</Th>
            <Th>Status</Th>
            {canDelete && <Th className="w-12" aria-label="Delete" />}
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                Loading attendance records...
              </Td>
            </TableRow>
          ) : records.length === 0 ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                No attendance records found.
              </Td>
            </TableRow>
          ) : (
            records.map((rec) => (
              <TableRow key={rec._id}>
                <Td className="font-medium">{formatDate(rec.date)}</Td>
                <Td>
                  <div>{rec.employee?.name || "—"}</div>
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
            ))
          )}
        </tbody>
      </DataTableWrapper>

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
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Record</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
