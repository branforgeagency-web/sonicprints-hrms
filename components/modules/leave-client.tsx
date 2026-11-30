"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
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
import { formatDate } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import { RowDeleteButton } from "@/components/ui/row-delete-button";

interface LeaveRow {
  _id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: string;
  employee?: {
    _id: string;
    name: string;
    employeeCode: string;
    department: string;
  };
}

export function LeaveClient({
  currentUserRole,
  currentUserId,
}: {
  currentUserRole: UserRole;
  currentUserId: string;
}) {
  const [leaves, setLeaves] = React.useState<LeaveRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [formState, setFormState] = React.useState({
    leaveType: "casual",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: "",
  });

  const canApprove = ["admin", "hr", "manager"].includes(currentUserRole);
  const isHrOrAdmin = ["admin", "hr"].includes(currentUserRole);
  const todayStr = new Date().toISOString().slice(0, 10);

  function canCancel(lv: LeaveRow) {
    const isOwner = lv.employee?._id === currentUserId;
    if (!isOwner && !isHrOrAdmin) return false;
    if (lv.status === "pending") return true;
    if (lv.status === "approved") return isHrOrAdmin || lv.startDate.slice(0, 10) > todayStr;
    return false;
  }

  const loadLeaves = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/leave");
      const data = await res.json();
      if (res.ok) setLeaves(data.leaves || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  async function submitLeave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formState),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to submit leave request");
      return;
    }
    toast.success("Leave request submitted");
    setModalOpen(false);
    setFormState({ ...formState, reason: "" });
    loadLeaves();
  }

  async function handleAction(id: string, status: "approved" | "rejected" | "cancelled") {
    if (status === "cancelled" && !confirm("Cancel this leave request?")) return;
    const res = await fetch(`/api/leave/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Action failed");
      return;
    }
    toast.success(`Leave ${status}`);
    loadLeaves();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Leave Management
          </h1>
          <p className="text-sm text-slate-500">
            Apply for time off and review team leave requests.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Apply for Leave
        </Button>
      </div>

      <DataTableWrapper label="Leave requests">
        <TableHead>
          <tr>
            <Th>Employee</Th>
            <Th>Type</Th>
            <Th>Period</Th>
            <Th>Days</Th>
            <Th>Reason</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                Loading leave requests...
              </Td>
            </TableRow>
          ) : leaves.length === 0 ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                No leave requests found.
              </Td>
            </TableRow>
          ) : (
            leaves.map((lv) => (
              <TableRow key={lv._id}>
                <Td>
                  <div className="font-medium">{lv.employee?.name || "—"}</div>
                  <div className="text-xs text-slate-500">
                    {lv.employee?.department}
                  </div>
                </Td>
                <Td className="capitalize">{lv.leaveType}</Td>
                <Td>
                  {formatDate(lv.startDate)} – {formatDate(lv.endDate)}
                </Td>
                <Td>{lv.days}</Td>
                <Td className="max-w-xs truncate">{lv.reason}</Td>
                <Td>
                  <Badge variant={statusVariant(lv.status)}>{lv.status}</Badge>
                </Td>
                <Td className="text-right">
                  <div className="inline-flex gap-1">
                    {canApprove &&
                      lv.status === "pending" &&
                      (lv.employee?._id !== currentUserId || currentUserRole === "admin") && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAction(lv._id, "approved")}
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAction(lv._id, "rejected")}
                          >
                            <X className="h-3.5 w-3.5 text-red-600" />
                            Reject
                          </Button>
                        </>
                      )}
                    {(isHrOrAdmin || (lv.employee?._id === currentUserId && lv.status === "pending")) && (
                      <RowDeleteButton
                        url={`/api/leave/${lv._id}`}
                        label={`${lv.leaveType} leave of ${lv.employee?.name ?? "employee"}`}
                        onDeleted={loadLeaves}
                      />
                    )}
                    {canCancel(lv) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAction(lv._id, "cancelled")}
                      >
                        Cancel
                      </Button>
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
        title="Apply for Leave"
      >
        <form onSubmit={submitLeave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lv-type">Leave Type</Label>
            <Select
              id="lv-type"
              value={formState.leaveType}
              onChange={(e) =>
                setFormState({ ...formState, leaveType: e.target.value })
              }
            >
              <option value="casual">Casual Leave</option>
              <option value="sick">Sick Leave</option>
              <option value="annual">Annual Leave</option>
              <option value="maternity">Maternity Leave</option>
              <option value="paternity">Paternity Leave</option>
              <option value="unpaid">Unpaid Leave</option>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lv-start">Start Date</Label>
              <Input
                id="lv-start"
                type="date"
                required
                value={formState.startDate}
                onChange={(e) =>
                  setFormState({ ...formState, startDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lv-end">End Date</Label>
              <Input
                id="lv-end"
                type="date"
                required
                value={formState.endDate}
                onChange={(e) =>
                  setFormState({ ...formState, endDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lv-reason">Reason</Label>
            <Textarea
              id="lv-reason"
              required
              minLength={5}
              placeholder="Explain your leave request..."
              value={formState.reason}
              onChange={(e) =>
                setFormState({ ...formState, reason: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
