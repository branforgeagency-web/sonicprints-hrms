"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Check, X, Upload, ExternalLink } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";
import { RowDeleteButton } from "@/components/ui/row-delete-button";

interface ExpenseRow {
  _id: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  status: string;
  receiptUrl: string;
  submittedBy?: { _id: string; name: string; department: string };
}

export function ExpensesClient({
  currentUserRole,
  currentUserId,
}: {
  currentUserRole: UserRole;
  currentUserId: string;
}) {
  const [expenses, setExpenses] = React.useState<ExpenseRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  const [formState, setFormState] = React.useState({
    title: "",
    category: "materials",
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    receiptUrl: "",
    notes: "",
  });

  const canApprove = ["admin", "hr"].includes(currentUserRole);

  const loadExpenses = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/expenses");
      const data = await res.json();
      if (res.ok) setExpenses(data.expenses || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("subfolder", "receipts");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Upload failed");
        return;
      }
      setFormState((prev) => ({ ...prev, receiptUrl: data.file.relativePath }));
      toast.success("Receipt uploaded");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formState),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to submit expense");
      return;
    }
    toast.success("Expense submitted");
    setModalOpen(false);
    setFormState({
      title: "",
      category: "materials",
      amount: 0,
      date: new Date().toISOString().slice(0, 10),
      receiptUrl: "",
      notes: "",
    });
    loadExpenses();
  }

  async function handleAction(id: string, status: "approved" | "rejected" | "reimbursed") {
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`Expense ${status}`);
      loadExpenses();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Action failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Expense Management
          </h1>
          <p className="text-sm text-slate-500">
            Submit operational or travel expenses with receipts and track approvals.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Submit Expense
        </Button>
      </div>

      <DataTableWrapper label="Expenses table">
        <TableHead>
          <tr>
            <Th>Title</Th>
            <Th>Category</Th>
            <Th>Submitted By</Th>
            <Th>Date</Th>
            <Th>Amount</Th>
            <Th>Receipt</Th>
            <Th>Status</Th>
            {canApprove && <Th className="text-right">Review</Th>}
            <Th className="w-12" aria-label="Delete" />
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={9} className="py-8 text-center text-slate-500">
                Loading expenses...
              </Td>
            </TableRow>
          ) : expenses.length === 0 ? (
            <TableRow>
              <Td colSpan={9} className="py-8 text-center text-slate-500">
                No expenses recorded yet.
              </Td>
            </TableRow>
          ) : (
            expenses.map((ex) => (
              <TableRow key={ex._id}>
                <Td className="font-medium">{ex.title}</Td>
                <Td className="capitalize">{ex.category}</Td>
                <Td>{ex.submittedBy?.name || "—"}</Td>
                <Td>{formatDate(ex.date)}</Td>
                <Td className="font-semibold">{formatCurrency(ex.amount)}</Td>
                <Td>
                  {ex.receiptUrl ? (
                    <a
                      href={ex.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                    >
                      View <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>
                  <Badge variant={statusVariant(ex.status)}>{ex.status}</Badge>
                </Td>
                {canApprove && (
                  <Td className="text-right">
                    {ex.status === "approved" &&
                      (ex.submittedBy?._id !== currentUserId || currentUserRole === "admin") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAction(ex._id, "reimbursed")}
                        >
                          Mark Reimbursed
                        </Button>
                      )}
                    {ex.status === "pending" &&
                      (ex.submittedBy?._id !== currentUserId || currentUserRole === "admin") && (
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAction(ex._id, "approved")}
                        >
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAction(ex._id, "rejected")}
                        >
                          <X className="h-3.5 w-3.5 text-red-600" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </Td>
                )}
                <Td className="text-right">
                  {(currentUserRole === "admin" || (ex.submittedBy?._id === currentUserId && ex.status === "pending")) && (
                    <RowDeleteButton url={`/api/expenses/${ex._id}`} label={`expense claim "${ex.title}"`} onDeleted={loadExpenses} />
                  )}
                </Td>
              </TableRow>
            ))
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Submit Expense Claim"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ex-title">Expense Title</Label>
            <Input
              id="ex-title"
              required
              value={formState.title}
              onChange={(e) =>
                setFormState({ ...formState, title: e.target.value })
              }
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ex-cat">Category</Label>
              <Select
                id="ex-cat"
                value={formState.category}
                onChange={(e) =>
                  setFormState({ ...formState, category: e.target.value })
                }
              >
                <option value="materials">Printing Materials</option>
                <option value="equipment">Equipment</option>
                <option value="travel">Travel</option>
                <option value="utilities">Utilities</option>
                <option value="marketing">Marketing</option>
                <option value="maintenance">Maintenance</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-amt">Amount (INR)</Label>
              <Input
                id="ex-amt"
                type="number"
                min={1}
                required
                value={formState.amount}
                onChange={(e) =>
                  setFormState({ ...formState, amount: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-date">Date</Label>
              <Input
                id="ex-date"
                type="date"
                required
                value={formState.date}
                onChange={(e) =>
                  setFormState({ ...formState, date: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-receipt">Receipt (JPEG/PNG/PDF)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="ex-receipt"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={handleFileUpload}
                  disabled={uploading}
                />
                {uploading && <Upload className="h-4 w-4 animate-pulse text-blue-600" />}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-notes">Notes</Label>
            <Textarea
              id="ex-notes"
              value={formState.notes}
              onChange={(e) =>
                setFormState({ ...formState, notes: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading}>
              Submit Expense
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
