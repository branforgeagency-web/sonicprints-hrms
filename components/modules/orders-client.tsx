"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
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
import { ListSelect, useLists } from "@/components/ui/list-select";

interface OrderRow {
  _id: string;
  orderNumber: string;
  title: string;
  printType: string;
  totalAmount: number;
  materialCost?: number;
  status: string;
  dueDate: string;
  client?: { _id: string; company: string; name: string };
}

const ORDER_LISTS = ["print-type"] as const;

export function OrdersClient({
  clients,
}: {
  clients: Array<{ _id: string; company: string; name: string }>;
}) {
  const { lists, reload: reloadLists } = useLists(ORDER_LISTS);
  const [orders, setOrders] = React.useState<OrderRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [formState, setFormState] = React.useState({
    orderNumber: `ORD-${Date.now().toString().slice(-5)}`,
    clientId: clients[0]?._id || "",
    title: "",
    printType: "Offset Printing",
    taxRate: 18,
    dueDate: new Date().toISOString().slice(0, 10),
    description: "",
    quantity: 100,
    unitPrice: 50,
  });

  const loadOrders = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/orders");
      const data = await res.json();
      if (res.ok) setOrders(data.orders || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderNumber: formState.orderNumber,
        clientId: formState.clientId,
        title: formState.title,
        printType: formState.printType,
        taxRate: formState.taxRate,
        dueDate: formState.dueDate,
        items: [
          {
            description: formState.description || formState.title,
            quantity: formState.quantity,
            unitPrice: formState.unitPrice,
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create order");
      return;
    }
    toast.success("Print order created");
    setModalOpen(false);
    loadOrders();
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success("Order status updated");
      loadOrders();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Action failed");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this order?")) return;
    const res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Order deleted");
      loadOrders();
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
            Print Orders
          </h1>
          <p className="text-sm text-slate-500">
            Track client print jobs from intake through production and delivery.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Order
        </Button>
      </div>

      <DataTableWrapper label="Print orders table">
        <TableHead>
          <tr>
            <Th>Order #</Th>
            <Th>Title</Th>
            <Th>Client</Th>
            <Th>Print Type</Th>
            <Th>Due Date</Th>
            <Th>Total</Th>
            <Th>Material Cost</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={9} className="py-8 text-center text-slate-500">
                Loading orders...
              </Td>
            </TableRow>
          ) : orders.length === 0 ? (
            <TableRow>
              <Td colSpan={9} className="py-8 text-center text-slate-500">
                No orders created yet.
              </Td>
            </TableRow>
          ) : (
            orders.map((ord) => (
              <TableRow key={ord._id}>
                <Td className="font-mono text-xs font-medium">{ord.orderNumber}</Td>
                <Td className="font-medium">{ord.title}</Td>
                <Td>{ord.client?.company || ord.client?.name || "—"}</Td>
                <Td>{ord.printType}</Td>
                <Td>{formatDate(ord.dueDate)}</Td>
                <Td className="font-semibold">{formatCurrency(ord.totalAmount)}</Td>
                <Td className="text-slate-600">
                  {ord.materialCost ? formatCurrency(ord.materialCost) : "—"}
                </Td>
                <Td>
                  <Select
                    aria-label={`Status for ${ord.orderNumber}`}
                    className="h-8 w-36 text-xs"
                    value={ord.status}
                    onChange={(e) => updateStatus(ord._id, e.target.value)}
                  >
                    <option value="pending">Pending</option>
                    <option value="in-production">In Production</option>
                    <option value="quality-check">Quality Check</option>
                    <option value="completed">Completed</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                </Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-2">
                    <Badge variant={statusVariant(ord.status)}>{ord.status}</Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDelete(ord._id)}
                      aria-label={`Delete ${ord.orderNumber}`}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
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
        title="Create Print Order"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ord-num">Order Number</Label>
              <Input
                id="ord-num"
                required
                value={formState.orderNumber}
                onChange={(e) =>
                  setFormState({ ...formState, orderNumber: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-client">Client</Label>
              <Select
                id="ord-client"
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
                      {c.company} ({c.name})
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-title">Order Title</Label>
              <Input
                id="ord-title"
                required
                placeholder="Brochure Batch 5000"
                value={formState.title}
                onChange={(e) =>
                  setFormState({ ...formState, title: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-type">Print Type</Label>
              <ListSelect
                id="ord-type"
                kind="print-type"
                required
                value={formState.printType}
                list={lists["print-type"]}
                onAdded={reloadLists}
                onChange={(printType) => setFormState({ ...formState, printType })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-qty">Quantity</Label>
              <Input
                id="ord-qty"
                type="number"
                min={1}
                value={formState.quantity}
                onChange={(e) =>
                  setFormState({ ...formState, quantity: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-price">Unit Price (INR)</Label>
              <Input
                id="ord-price"
                type="number"
                min={0}
                value={formState.unitPrice}
                onChange={(e) =>
                  setFormState({ ...formState, unitPrice: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-tax">Tax Rate (%)</Label>
              <Input
                id="ord-tax"
                type="number"
                min={0}
                value={formState.taxRate}
                onChange={(e) =>
                  setFormState({ ...formState, taxRate: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ord-due">Due Date</Label>
              <Input
                id="ord-due"
                type="date"
                required
                value={formState.dueDate}
                onChange={(e) =>
                  setFormState({ ...formState, dueDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={clients.length === 0}>
              Create Order
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
