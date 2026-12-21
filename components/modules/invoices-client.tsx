"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, FileDown, CheckCircle2, X } from "lucide-react";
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
import { downloadInvoicePDF, type CompanyDetails } from "@/lib/utils/pdf";
import { RowDeleteButton } from "@/components/ui/row-delete-button";

interface InvoiceRow {
  _id: string;
  invoiceNumber: string;
  invoiceType?: "with-gst" | "without-gst";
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
  const blankLine = { description: "", quantity: "1", unitPrice: "" };
  const makeFreshForm = React.useCallback(
    () => ({
      invoiceNumber: `INV-${Date.now().toString().slice(-5)}`,
      clientId: clients[0]?._id || "",
      issueDate: todayStr,
      dueDate: todayStr,
      taxRate: 18,
      notes: "",
      items: [{ ...blankLine }],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients]
  );

  const [formState, setFormState] = React.useState(makeFreshForm);
  const [busy, setBusy] = React.useState(false);

  const openNewModal = () => {
    setFormState(makeFreshForm());
    setModalOpen(true);
  };

  function setLine(idx: number, patch: Partial<typeof blankLine>) {
    setFormState((f) => ({
      ...f,
      items: f.items.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    }));
  }

  const subtotal = formState.items.reduce(
    (sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0),
    0
  );
  const taxAmount = (subtotal * (Number(formState.taxRate) || 0)) / 100;
  const grandTotal = subtotal + taxAmount;


  const [company, setCompany] = React.useState<CompanyDetails>({});
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/settings");
      if (res.ok && !cancelled) setCompany((await res.json()).settings ?? {});
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function downloadPdf(inv: InvoiceRow) {
    try {
      await downloadInvoicePDF(inv, company);
    } catch {
      toast.error("Could not create the PDF");
    }
  }

  const [reloadKey, setReloadKey] = React.useState(0);
  const loadInvoices = React.useCallback(() => setReloadKey((k) => k + 1), []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/invoices");
        const data = await res.json();
        if (!cancelled && res.ok) setInvoices(data.invoices || []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceNumber: formState.invoiceNumber,
        invoiceType: "with-gst",
        clientId: formState.clientId,
        issueDate: formState.issueDate,
        dueDate: formState.dueDate,
        taxRate: Number(formState.taxRate) || 0,
        status: "sent",
        notes: formState.notes,
        items: formState.items.map((i) => ({
          description: i.description,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
        })),
      }),
    });
    setBusy(false);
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
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0d1f14]">
            Invoices &amp; Billing
          </h1>
          <p className="text-sm text-[#5c665e]">
            Create GST tax invoices and export PDFs.
          </p>
        </div>
        <Button onClick={openNewModal}>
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
            <Th>Tax</Th>
            <Th>Total Amount</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-[#5c665e]">
                Loading invoices...
              </Td>
            </TableRow>
          ) : invoices.length === 0 ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-[#5c665e]">
                No invoices created yet.
              </Td>
            </TableRow>
          ) : (
            invoices.map((inv) => {
              return (
                <TableRow key={inv._id}>
                  <Td className="font-mono text-xs font-medium">
                    {inv.invoiceNumber}
                  </Td>
                  <Td className="font-medium">
                    {inv.client?.company || inv.client?.name || "—"}
                  </Td>
                  <Td>{formatDate(inv.issueDate)}</Td>
                  <Td>{formatDate(inv.dueDate)}</Td>
                  <Td className="text-xs text-[#5c665e]">
                    {`${formatCurrency(inv.taxAmount)} (${inv.taxRate}%)`}
                  </Td>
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
                        onClick={() => downloadPdf(inv)}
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
                      <RowDeleteButton url={`/api/invoices/${inv._id}`} label={`invoice ${inv.invoiceNumber}`} onDeleted={loadInvoices} />
                    </div>
                  </Td>
                </TableRow>
              );
            })
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Invoice"
        description="GST tax invoice."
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
            <Label htmlFor="inv-tax">GST Rate (%)</Label>
            <Input
              id="inv-tax"
              type="number"
              min={0}
              step="any"
              value={formState.taxRate}
              onChange={(e) =>
                setFormState({ ...formState, taxRate: Number(e.target.value) })
              }
            />
          </div>

          <div className="space-y-2">
            <Label>Items</Label>
            {formState.items.map((line, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_70px_100px_32px] gap-2">
                <Input
                  required
                  placeholder="Product / Description"
                  aria-label={`Item ${idx + 1} description`}
                  value={line.description}
                  onChange={(e) => setLine(idx, { description: e.target.value })}
                />
                <Input
                  required
                  type="number"
                  min={1}
                  aria-label={`Item ${idx + 1} quantity`}
                  value={line.quantity}
                  onChange={(e) => setLine(idx, { quantity: e.target.value })}
                />
                <Input
                  required
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Rate"
                  aria-label={`Item ${idx + 1} rate`}
                  value={line.unitPrice}
                  onChange={(e) => setLine(idx, { unitPrice: e.target.value })}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={formState.items.length === 1}
                  aria-label={`Remove item ${idx + 1}`}
                  onClick={() =>
                    setFormState((f) => ({
                      ...f,
                      items: f.items.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setFormState((f) => ({
                    ...f,
                    items: [...f.items, { ...blankLine }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </Button>
              <div className="text-right text-xs text-[#5c665e]">
                <span>Subtotal {formatCurrency(subtotal)}</span>
                <span className="mx-1.5">·</span>
                <span>
                  GST ({Number(formState.taxRate) || 0}%) {formatCurrency(taxAmount)}
                </span>
                <span className="mx-1.5">·</span>
                <span className="text-sm font-semibold text-[#0d1f14] tabular-nums">
                  Total {formatCurrency(grandTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || clients.length === 0}>
              {busy ? "Saving…" : "Create Invoice"}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
