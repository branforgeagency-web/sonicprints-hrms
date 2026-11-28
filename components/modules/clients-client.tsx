"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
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
import type { UserRole } from "@/lib/permissions/roles";

interface ClientRow {
  _id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  gstNumber: string;
  status: "active" | "inactive" | "prospect";
  notes: string;
}

export function ClientsClient({ currentUserRole }: { currentUserRole: UserRole }) {
  const [clients, setClients] = React.useState<ClientRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClientRow | null>(null);
  const [formState, setFormState] = React.useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    address: "",
    gstNumber: "",
    status: "active" as "active" | "inactive" | "prospect",
    notes: "",
  });

  const loadClients = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      const res = await fetch(`/api/clients?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setClients(data.clients || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  React.useEffect(() => {
    loadClients();
  }, [loadClients]);

  function openCreate() {
    setEditing(null);
    setFormState({
      name: "",
      company: "",
      email: "",
      phone: "",
      address: "",
      gstNumber: "",
      status: "active",
      notes: "",
    });
    setModalOpen(true);
  }

  function openEdit(c: ClientRow) {
    setEditing(c);
    setFormState({
      name: c.name,
      company: c.company,
      email: c.email,
      phone: c.phone,
      address: c.address || "",
      gstNumber: c.gstNumber || "",
      status: c.status,
      notes: c.notes || "",
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const url = editing ? `/api/clients/${editing._id}` : "/api/clients";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formState),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to save client");
      return;
    }
    toast.success(editing ? "Client updated" : "Client created");
    setModalOpen(false);
    loadClients();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this client?")) return;
    const res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Failed to delete client");
      return;
    }
    toast.success("Client deleted");
    loadClients();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Client Directory
          </h1>
          <p className="text-sm text-slate-500">
            Manage Sonic Prints B2B &amp; retail printing clients.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Client
        </Button>
      </div>

      <search className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Search clients by name, company, or email..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </search>

      <DataTableWrapper label="Clients table">
        <TableHead>
          <tr>
            <Th>Company</Th>
            <Th>Contact Person</Th>
            <Th>Phone</Th>
            <Th>GSTIN</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={6} className="py-8 text-center text-slate-500">
                Loading clients...
              </Td>
            </TableRow>
          ) : clients.length === 0 ? (
            <TableRow>
              <Td colSpan={6} className="py-8 text-center text-slate-500">
                No clients recorded yet.
              </Td>
            </TableRow>
          ) : (
            clients.map((c) => (
              <TableRow key={c._id}>
                <Td className="font-medium">{c.company}</Td>
                <Td>
                  <div>{c.name}</div>
                  <div className="text-xs text-slate-500">{c.email}</div>
                </Td>
                <Td>{c.phone}</Td>
                <Td className="font-mono text-xs">{c.gstNumber || "—"}</Td>
                <Td>
                  <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                </Td>
                <Td className="text-right">
                  <div className="inline-flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEdit(c)}
                      aria-label={`Edit ${c.company}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {currentUserRole === "admin" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(c._id)}
                        aria-label={`Delete ${c.company}`}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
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
        title={editing ? "Edit Client" : "Add Client"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cl-company">Company Name</Label>
              <Input
                id="cl-company"
                required
                value={formState.company}
                onChange={(e) =>
                  setFormState({ ...formState, company: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-name">Contact Name</Label>
              <Input
                id="cl-name"
                required
                value={formState.name}
                onChange={(e) =>
                  setFormState({ ...formState, name: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-email">Email</Label>
              <Input
                id="cl-email"
                type="email"
                required
                value={formState.email}
                onChange={(e) =>
                  setFormState({ ...formState, email: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-phone">Phone</Label>
              <Input
                id="cl-phone"
                required
                value={formState.phone}
                onChange={(e) =>
                  setFormState({ ...formState, phone: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-gst">GST Number</Label>
              <Input
                id="cl-gst"
                value={formState.gstNumber}
                onChange={(e) =>
                  setFormState({ ...formState, gstNumber: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-status">Status</Label>
              <Select
                id="cl-status"
                value={formState.status}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    status: e.target.value as "active" | "inactive" | "prospect",
                  })
                }
              >
                <option value="active">Active</option>
                <option value="prospect">Prospect</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cl-addr">Address</Label>
            <Textarea
              id="cl-addr"
              value={formState.address}
              onChange={(e) =>
                setFormState({ ...formState, address: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Client</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
