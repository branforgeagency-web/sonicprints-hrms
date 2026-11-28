"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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

interface ProjectRow {
  _id: string;
  name: string;
  code: string;
  status: string;
  priority: string;
  startDate: string;
  endDate?: string;
  budget: number;
  client?: { company: string; name: string };
  manager?: { name: string };
}

export function ProjectsClient({
  currentUserRole,
  employees,
  clients,
}: {
  currentUserRole: UserRole;
  employees: Array<{ _id: string; name: string; employeeCode: string }>;
  clients: Array<{ _id: string; company: string }>;
}) {
  const [projects, setProjects] = React.useState<ProjectRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [formState, setFormState] = React.useState({
    name: "",
    code: `PRJ-${Date.now().toString().slice(-4)}`,
    clientId: "",
    managerId: employees[0]?._id || "",
    status: "active",
    priority: "medium",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    budget: 0,
    description: "",
  });

  const canCreate = ["admin", "manager"].includes(currentUserRole);

  const loadProjects = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (res.ok) setProjects(data.projects || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...formState,
        clientId: formState.clientId || null,
        endDate: formState.endDate || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create project");
      return;
    }
    toast.success("Project created");
    setModalOpen(false);
    loadProjects();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Projects
          </h1>
          <p className="text-sm text-slate-500">
            Production and client delivery projects across Sonic Prints.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      <DataTableWrapper label="Projects table">
        <TableHead>
          <tr>
            <Th>Code</Th>
            <Th>Project Name</Th>
            <Th>Client</Th>
            <Th>Manager</Th>
            {currentUserRole === "admin" && <Th>Budget</Th>}
            <Th>Start Date</Th>
            <Th>Priority</Th>
            <Th>Status</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-slate-500">
                Loading projects...
              </Td>
            </TableRow>
          ) : projects.length === 0 ? (
            <TableRow>
              <Td colSpan={8} className="py-8 text-center text-slate-500">
                No projects found.
              </Td>
            </TableRow>
          ) : (
            projects.map((p) => (
              <TableRow key={p._id}>
                <Td className="font-mono text-xs font-medium">{p.code}</Td>
                <Td className="font-medium">{p.name}</Td>
                <Td>{p.client?.company || "Internal"}</Td>
                <Td>{p.manager?.name || "—"}</Td>
                {currentUserRole === "admin" && <Td>{formatCurrency(p.budget)}</Td>}
                <Td>{formatDate(p.startDate)}</Td>
                <Td>
                  <Badge variant={statusVariant(p.priority)}>{p.priority}</Badge>
                </Td>
                <Td>
                  <Badge variant={statusVariant(p.status)}>{p.status}</Badge>
                </Td>
              </TableRow>
            ))
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Project"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prj-code">Project Code</Label>
              <Input
                id="prj-code"
                required
                value={formState.code}
                onChange={(e) =>
                  setFormState({ ...formState, code: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prj-name">Project Name</Label>
              <Input
                id="prj-name"
                required
                value={formState.name}
                onChange={(e) =>
                  setFormState({ ...formState, name: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prj-mgr">Manager</Label>
              <Select
                id="prj-mgr"
                value={formState.managerId}
                onChange={(e) =>
                  setFormState({ ...formState, managerId: e.target.value })
                }
              >
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.name} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prj-client">Client (Optional)</Label>
              <Select
                id="prj-client"
                value={formState.clientId}
                onChange={(e) =>
                  setFormState({ ...formState, clientId: e.target.value })
                }
              >
                <option value="">Internal Project</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prj-start">Start Date</Label>
              <Input
                id="prj-start"
                type="date"
                required
                value={formState.startDate}
                onChange={(e) =>
                  setFormState({ ...formState, startDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prj-budget">Budget (INR)</Label>
              <Input
                id="prj-budget"
                type="number"
                min={0}
                value={formState.budget}
                onChange={(e) =>
                  setFormState({ ...formState, budget: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prj-desc">Description</Label>
            <Textarea
              id="prj-desc"
              value={formState.description}
              onChange={(e) =>
                setFormState({ ...formState, description: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Project</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
