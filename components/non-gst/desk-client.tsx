"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, FileDown, KeyRound, LogOut, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge, statusVariant } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import { DataTableWrapper, TableHead, TableRow, Th, Td } from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/utils";
import { downloadInvoicePDF, type CompanyDetails } from "@/lib/utils/pdf";

interface Bill {
  _id: string;
  invoiceNumber: string;
  invoiceType: "without-gst";
  issueDate: string;
  dueDate: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  status: string;
  notes?: string;
  client?: { _id: string; name: string; company: string; email: string; address: string; gstNumber: string };
  items: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
}

interface Bucket {
  total: number;
  count: number;
}

interface Summary {
  billed: Bucket;
  paid: Bucket;
  outstanding: Bucket;
  overdue: Bucket;
  thisMonth: Bucket;
}

const EMPTY_SUMMARY: Summary = {
  billed: { total: 0, count: 0 },
  paid: { total: 0, count: 0 },
  outstanding: { total: 0, count: 0 },
  overdue: { total: 0, count: 0 },
  thisMonth: { total: 0, count: 0 },
};

const STATUS_FILTERS = ["all", "sent", "overdue", "paid", "draft", "cancelled"] as const;

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function NonGstDeskClient({
  email,
  expiresAt,
  isStarter,
}: {
  email: string;
  expiresAt: string;
  isStarter: boolean;
}) {
  const router = useRouter();
  const [bills, setBills] = React.useState<Bill[]>([]);
  const [summary, setSummary] = React.useState<Summary>(EMPTY_SUMMARY);
  const [company, setCompany] = React.useState<CompanyDetails>({});
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState<(typeof STATUS_FILTERS)[number]>("all");
  const [version, setVersion] = React.useState(0);
  const [clients, setClients] = React.useState<Array<{ _id: string; company: string; name: string }>>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);

  const signedOut = React.useCallback(() => {
    toast.error("Signed out of the Billing Desk.");
    router.replace("/non-gst/login");
    router.refresh();
  }, [router]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/non-gst/bills?status=${status}`);
        if (res.status === 401) return signedOut();
        const data = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setBills(data.bills ?? []);
          setSummary(data.summary ?? EMPTY_SUMMARY);
          setCompany(data.company ?? {});
        } else toast.error(data.error || "Could not load bills");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, version, signedOut]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/non-gst/clients");
      if (res.ok && !cancelled) setClients((await res.json()).clients ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Send the user back to the login screen when the 8-hour session ends.
  React.useEffect(() => {
    const ms = new Date(expiresAt).getTime() - Date.now();
    const t = window.setTimeout(signedOut, Math.max(1000, ms));
    return () => window.clearTimeout(t);
  }, [expiresAt, signedOut]);

  async function signOut() {
    await fetch("/api/non-gst/login", { method: "DELETE" });
    router.replace("/non-gst/login");
    router.refresh();
  }

  async function changeLogin() {
    await fetch("/api/non-gst/login", { method: "DELETE" });
    router.replace("/non-gst/login?change=1");
    router.refresh();
  }

  async function update(bill: Bill, patch: Record<string, unknown>, success: string) {
    const res = await fetch(`/api/non-gst/bills/${bill._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) return signedOut();
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(data.error || "Could not update bill");
    toast.success(success);
    reload();
  }

  async function remove(bill: Bill) {
    if (!window.confirm(`Delete bill ${bill.invoiceNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/non-gst/bills/${bill._id}`, { method: "DELETE" });
    if (res.status === 401) return signedOut();
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(data.error || "Could not delete bill");
    toast.success("Bill deleted");
    reload();
  }

  const cards: Array<{ label: string; bucket: Bucket; tone: string }> = [
    { label: "This Month", bucket: summary.thisMonth, tone: "text-[#0d1f14]" },
    { label: "Total Billed", bucket: summary.billed, tone: "text-[#0d1f14]" },
    { label: "Received", bucket: summary.paid, tone: "text-emerald-700" },
    { label: "Outstanding", bucket: summary.outstanding, tone: "text-amber-700" },
    { label: "Overdue", bucket: summary.overdue, tone: "text-red-700" },
  ];

  return (
    <div className="min-h-screen bg-[#f6f4ef]">
      <header className="bg-[#0d1f14] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="text-lg font-semibold">Billing Desk</div>
            <div className="text-xs text-white/60">Without-GST bills · signed in as {email}</div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="bg-transparent text-white hover:bg-white/10" onClick={changeLogin}>
              <KeyRound className="h-3.5 w-3.5" />
              Change Login
            </Button>
            <Button size="sm" variant="outline" className="bg-transparent text-white hover:bg-white/10" onClick={signOut}>
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {isStarter && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <span>
              <strong>You are using the starter login.</strong> A manager should set a private email and password now.
            </span>
            <Button size="sm" variant="outline" onClick={changeLogin}>
              <KeyRound className="h-3.5 w-3.5" />
              Set Real Login
            </Button>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {cards.map((c) => (
            <div key={c.label} className="rounded-xl border border-[#e5e2dc] bg-white p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-[#5c665e]">{c.label}</div>
              <div className={`mt-1 text-xl font-bold tabular-nums ${c.tone}`}>{formatCurrency(c.bucket.total)}</div>
              <div className="text-xs text-[#7a837c]">
                {c.bucket.count} bill{c.bucket.count === 1 ? "" : "s"}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <Button
                key={s}
                size="sm"
                variant={status === s ? "default" : "outline"}
                className="capitalize"
                onClick={() => {
                  if (s === status) return;
                  setLoading(true);
                  setStatus(s);
                }}
              >
                {s === "all" ? "All Bills" : s}
              </Button>
            ))}
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Bill
          </Button>
        </div>

        <DataTableWrapper label="Without-GST bills">
          <TableHead>
            <tr>
              <Th>Bill #</Th>
              <Th>Client</Th>
              <Th>Issue Date</Th>
              <Th>Due Date</Th>
              <Th>Amount</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableRow>
                <Td colSpan={7} className="py-8 text-center text-[#5c665e]">
                  Loading bills…
                </Td>
              </TableRow>
            ) : bills.length === 0 ? (
              <TableRow>
                <Td colSpan={7} className="py-8 text-center text-[#5c665e]">
                  No bills here yet.
                </Td>
              </TableRow>
            ) : (
              bills.map((b) => (
                <TableRow key={b._id}>
                  <Td className="font-mono text-xs font-medium">{b.invoiceNumber}</Td>
                  <Td className="font-medium">{b.client?.company || b.client?.name || "—"}</Td>
                  <Td>{formatDate(b.issueDate)}</Td>
                  <Td>{formatDate(b.dueDate)}</Td>
                  <Td className="font-semibold tabular-nums">{formatCurrency(b.totalAmount)}</Td>
                  <Td>
                    <Badge variant={statusVariant(b.status)}>{b.status}</Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="outline" onClick={() =>
                          downloadInvoicePDF(b, company).catch(() => toast.error("Could not create the PDF"))
                        }>
                        <FileDown className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                      {b.status !== "paid" && b.status !== "cancelled" && (
                        <Button size="sm" onClick={() => update(b, { status: "paid" }, "Marked as paid")}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Paid
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${b.invoiceNumber}`}
                        onClick={() => remove(b)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </Td>
                </TableRow>
              ))
            )}
          </tbody>
        </DataTableWrapper>
      </main>

      <NewBillDialog
        open={modalOpen}
        clients={clients}
        onClose={() => setModalOpen(false)}
        onSignedOut={signedOut}
        onSaved={() => {
          setModalOpen(false);
          reload();
        }}
      />
    </div>
  );
}

function NewBillDialog({
  open,
  clients,
  onClose,
  onSaved,
  onSignedOut,
}: {
  open: boolean;
  clients: Array<{ _id: string; company: string; name: string }>;
  onClose: () => void;
  onSaved: () => void;
  onSignedOut: () => void;
}) {
  const blankLine = { description: "", quantity: "1", unitPrice: "" };
  const fresh = React.useCallback(
    () => ({
      invoiceNumber: `BILL-${Date.now().toString().slice(-6)}`,
      clientId: "",
      issueDate: today(),
      dueDate: today(),
      notes: "",
      items: [{ ...blankLine }],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [form, setForm] = React.useState(fresh);
  const [busy, setBusy] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm({ ...fresh(), clientId: clients[0]?._id ?? "" });
  }

  const total = form.items.reduce((a, i) => a + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0);

  function setLine(idx: number, patch: Partial<typeof blankLine>) {
    setForm((f) => ({ ...f, items: f.items.map((l, i) => (i === idx ? { ...l, ...patch } : l)) }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/non-gst/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        status: "sent",
        items: form.items.map((i) => ({
          description: i.description,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
        })),
      }),
    });
    setBusy(false);
    if (res.status === 401) return onSignedOut();
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(data.error || "Could not create bill");
    toast.success("Bill created");
    onSaved();
  }

  return (
    <ModalDialog open={open} onClose={onClose} title="New Without-GST Bill" description="No GST is added to these bills.">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nb-num">Bill Number</Label>
            <Input
              id="nb-num"
              required
              value={form.invoiceNumber}
              onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nb-client">Client</Label>
            <Select
              id="nb-client"
              required
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            >
              {clients.length === 0 ? (
                <option value="">No active clients</option>
              ) : (
                clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company || c.name}
                  </option>
                ))
              )}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nb-issue">Issue Date</Label>
            <Input
              id="nb-issue"
              type="date"
              required
              value={form.issueDate}
              onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nb-due">Due Date</Label>
            <Input
              id="nb-due"
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Items</Label>
          {form.items.map((line, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_70px_100px_32px] gap-2">
              <Input
                required
                placeholder="Description"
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
                disabled={form.items.length === 1}
                aria-label={`Remove item ${idx + 1}`}
                onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setForm((f) => ({ ...f, items: [...f.items, { ...blankLine }] }))}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </Button>
            <div className="text-sm">
              Total: <span className="font-semibold tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="nb-notes">Notes</Label>
          <Textarea id="nb-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || clients.length === 0}>
            {busy ? "Saving…" : "Create Bill"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
