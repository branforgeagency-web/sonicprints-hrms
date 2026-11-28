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
  const [typeFilter, setTypeFilter] = React.useState<"all" | "with-gst" | "without-gst">("all");
  const [modalOpen, setModalOpen] = React.useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [formState, setFormState] = React.useState({
    invoiceNumber: `INV-${Date.now().toString().slice(-5)}`,
    invoiceType: "with-gst" as "with-gst" | "without-gst",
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
      const params = new URLSearchParams();
      if (typeFilter !== "all") params.set("invoiceType", typeFilter);
      const res = await fetch(`/api/invoices?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setInvoices(data.invoices || []);
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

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
        invoiceType: formState.invoiceType,
        clientId: formState.clientId,
        issueDate: formState.issueDate,
        dueDate: formState.dueDate,
        taxRate: formState.invoiceType === "without-gst" ? 0 : formState.taxRate,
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
            Create With GST (Tax Invoice) or Without GST (Non-GST Bill) invoices and export PDFs.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Invoice
        </Button>
      </div>

      {/* Invoice Type Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={typeFilter === "all" ? "secondary" : "outline"}
          onClick={() => setTypeFilter("all")}
        >
          All Invoices
        </Button>
        <Button
          size="sm"
          variant={typeFilter === "with-gst" ? "default" : "outline"}
          onClick={() => setTypeFilter("with-gst")}
        >
          With GST
        </Button>
        <Button
          size="sm"
          variant={typeFilter === "without-gst" ? "default" : "outline"}
          onClick={() => setTypeFilter("without-gst")}
        >
          Without GST
        </Button>
      </div>

      <DataTableWrapper label="Invoices table">
        <TableHead>
          <tr>
            <Th>Invoice #</Th>
            <Th>Type</Th>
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
              <Td colSpan={9} className="py-8 text-center text-[#5c665e]">
                Loading invoices...
              </Td>
            </TableRow>
          ) : invoices.length === 0 ? (
            <TableRow>
              <Td colSpan={9} className="py-8 text-center text-[#5c665e]">
                No invoices created yet.
              </Td>
            </TableRow>
          ) : (
            invoices.map((inv) => {
              const isNonGst = inv.invoiceType === "without-gst";
              return (
                <TableRow key={inv._id}>
                  <Td className="font-mono text-xs font-medium">
                    {inv.invoiceNumber}
                  </Td>
                  <Td>
                    <Badge variant={isNonGst ? "secondary" : "default"}>
                      {isNonGst ? "Without GST" : "With GST"}
                    </Badge>
                  </Td>
                  <Td className="font-medium">
                    {inv.client?.company || inv.client?.name || "—"}
                  </Td>
                  <Td>{formatDate(inv.issueDate)}</Td>
                  <Td>{formatDate(inv.dueDate)}</Td>
                  <Td className="text-xs text-[#5c665e]">
                    {isNonGst ? "—" : `${formatCurrency(inv.taxAmount)} (${inv.taxRate}%)`}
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
              );
            })
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Invoice"
        description="Choose With GST for a Tax Invoice or Without GST for a Non-GST bill."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Invoice Type</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setFormState({
                    ...formState,
                    invoiceType: "with-gst",
                    taxRate: formState.taxRate === 0 ? 18 : formState.taxRate,
                  })
                }
                className={`rounded-lg border px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  formState.invoiceType === "with-gst"
                    ? "border-[#b85a14] bg-[#fdf3eb] font-semibold text-[#0d1f14]"
                    : "border-[#d6d2c8] bg-white text-[#5c665e]"
                }`}
              >
                <div>With GST</div>
                <div className="text-xs font-normal text-[#5c665e]">
                  Tax Invoice + GSTIN
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  setFormState({
                    ...formState,
                    invoiceType: "without-gst",
                    taxRate: 0,
                  })
                }
                className={`rounded-lg border px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  formState.invoiceType === "without-gst"
                    ? "border-[#b85a14] bg-[#fdf3eb] font-semibold text-[#0d1f14]"
                    : "border-[#d6d2c8] bg-white text-[#5c665e]"
                }`}
              >
                <div>Without GST</div>
                <div className="text-xs font-normal text-[#5c665e]">
                  Non-GST / Cash Bill
                </div>
              </button>
            </div>
          </div>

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
            {formState.invoiceType === "with-gst" && (
              <div className="space-y-1.5">
                <Label htmlFor="inv-tax">GST Rate (%)</Label>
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
            )}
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
