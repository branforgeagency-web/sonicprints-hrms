"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, FileDown, CheckCircle2 } from "lucide-react";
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
import { downloadInvoicePDF } from "@/lib/utils/pdf";

interface InvoiceRow {
  _id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  status: string;
  notes?: string;
  client?: {
    _id: string;
    name: string;
    company: string;
    email: string;
    address: string;
    gstNumber: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
}

export function InvoicesClient({
  clients,
}: {
  clients: Array<{ _id: string; company: string; name: string }>;
}) {
  const [invoices, setInvoices] = React.useState<InvoiceRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [formState, setFormState] = React.useState({
    invoiceNumber: `INV-${Date.now().toString().slice(-5)}`,
    clientId: clients[0]?._id || "",
    issueDate: todayStr,
    dueDate: todayStr,
    taxRate: 18,
    description: "",
    quantity: 1,
    unitPrice: 1000,
    notes: "",
  });

  const loadInvoices = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/invoices");
      const data = await res.json();
      if (res.ok) setInvoices(data.invoices || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceNumber: formState.invoiceNumber,
        clientId: formState.clientId,
        issueDate: formState.issueDate,
        dueDate: formState.dueDate,
        taxRate: formState.taxRate,
        status: "sent",
        notes: formState.notes,
        items: [
          {
            description: formState.description,
            quantity: formState.quantity,
            unitPrice: formState.unitPrice,
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create invoice");
      return;
    }
    toast.success("Invoice created");
    setModalOpen(false);
    loadInvoices();
  }

  async function markPaid(id: string) {
    const res = await fetch(`/api/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "paid" }),
    });
    if (res.ok) {
      toast.success("Invoice marked as paid");
      loadInvoices();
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
            Invoices &amp; Billing
          </h1>
          <p className="text-sm text-slate-500">
            Generate GST-ready client invoices and export PDF statements.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Invoice
        </Button>
      </div>

      <DataTableWrapper label="Invoices table">
        <TableHead>
          <tr>
            <Th>Invoice #</Th>
            <Th>Client</Th>
            <Th>Issue Date</Th>
            <Th>Due Date</Th>
            <Th>Total Amount</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                Loading invoices...
              </Td>
            </TableRow>
          ) : invoices.length === 0 ? (
            <TableRow>
              <Td colSpan={7} className="py-8 text-center text-slate-500">
                No invoices created yet.
              </Td>
            </TableRow>
          ) : (
            invoices.map((inv) => (
              <TableRow key={inv._id}>
                <Td className="font-mono text-xs font-medium">
                  {inv.invoiceNumber}
                </Td>
                <Td className="font-medium">
                  {inv.client?.company || inv.client?.name || "—"}
                </Td>
                <Td>{formatDate(inv.issueDate)}</Td>
                <Td>{formatDate(inv.dueDate)}</Td>
                <Td className="font-semibold">
                  {formatCurrency(inv.totalAmount)}
                </Td>
                <Td>
                  <Badge variant={statusVariant(inv.status)}>{inv.status}</Badge>
                </Td>
                <Td className="text-right">
                  <div className="inline-flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadInvoicePDF(inv)}
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                    {inv.status !== "paid" && (
                      <Button size="sm" onClick={() => markPaid(inv._id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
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
        title="Create Invoice"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inv-num">Invoice Number</Label>
              <Input
                id="inv-num"
                required
                value={formState.invoiceNumber}
                onChange={(e) =>
                  setFormState({ ...formState, invoiceNumber: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-client">Client</Label>
              <Select
                id="inv-client"
                required
                value={formState.clientId}
                onChange={(e) =>
                  setFormState({ ...formState, clientId: e.target.value })
                }
              >
                {clients.length === 0 ? (
                  <option value="">Create a client first</option>
                ) : (
                  clients.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.company}
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-issue">Issue Date</Label>
              <Input
                id="inv-issue"
                type="date"
                required
                value={formState.issueDate}
                onChange={(e) =>
                  setFormState({ ...formState, issueDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-due">Due Date</Label>
              <Input
                id="inv-due"
                type="date"
                required
                value={formState.dueDate}
                onChange={(e) =>
                  setFormState({ ...formState, dueDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-desc">Line Item Description</Label>
            <Input
              id="inv-desc"
              required
              placeholder="Custom packaging & offset printing"
              value={formState.description}
              onChange={(e) =>
                setFormState({ ...formState, description: e.target.value })
              }
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-qty">Quantity</Label>
              <Input
                id="inv-qty"
                type="number"
                min={1}
                value={formState.quantity}
                onChange={(e) =>
                  setFormState({ ...formState, quantity: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-price">Unit Price (INR)</Label>
              <Input
                id="inv-price"
                type="number"
                min={0}
                value={formState.unitPrice}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    unitPrice: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-tax">Tax (%)</Label>
              <Input
                id="inv-tax"
                type="number"
                min={0}
                value={formState.taxRate}
                onChange={(e) =>
                  setFormState({ ...formState, taxRate: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={clients.length === 0}>
              Create Invoice
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
