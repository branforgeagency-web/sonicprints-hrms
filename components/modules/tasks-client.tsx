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
import { formatDate } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions/roles";

interface TaskRow {
  _id: string;
  title: string;
  status: "todo" | "in-progress" | "review" | "done";
  priority: string;
  dueDate?: string;
  estimatedHours: number;
  project?: { name: string; code: string };
  assignee?: { name: string; employeeCode: string };
}

export function TasksClient({
  currentUserRole,
  projects,
  employees,
}: {
  currentUserRole: UserRole;
  projects: Array<{ _id: string; name: string; code: string }>;
  employees: Array<{ _id: string; name: string; employeeCode: string }>;
}) {
  const [tasks, setTasks] = React.useState<TaskRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [formState, setFormState] = React.useState({
    title: "",
    description: "",
    projectId: projects[0]?._id || "",
    assigneeId: employees[0]?._id || "",
    priority: "medium",
    dueDate: "",
    estimatedHours: 4,
  });

  const canCreate = ["admin", "manager"].includes(currentUserRole);

  const loadTasks = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      if (res.ok) setTasks(data.tasks || []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...formState,
        dueDate: formState.dueDate || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create task");
      return;
    }
    toast.success("Task assigned");
    setModalOpen(false);
    setFormState({ ...formState, title: "", description: "" });
    loadTasks();
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success("Task updated");
      loadTasks();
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
            Task Board
          </h1>
          <p className="text-sm text-slate-500">
            Track deliverables, production steps, and team assignments.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        )}
      </div>

      <DataTableWrapper label="Tasks table">
        <TableHead>
          <tr>
            <Th>Task</Th>
            <Th>Project</Th>
            <Th>Assignee</Th>
            <Th>Priority</Th>
            <Th>Due Date</Th>
            <Th>Status</Th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableRow>
              <Td colSpan={6} className="py-8 text-center text-slate-500">
                Loading tasks...
              </Td>
            </TableRow>
          ) : tasks.length === 0 ? (
            <TableRow>
              <Td colSpan={6} className="py-8 text-center text-slate-500">
                No tasks found.
              </Td>
            </TableRow>
          ) : (
            tasks.map((t) => (
              <TableRow key={t._id}>
                <Td className="font-medium">{t.title}</Td>
                <Td>{t.project?.name || "—"}</Td>
                <Td>{t.assignee?.name || "—"}</Td>
                <Td>
                  <Badge variant={statusVariant(t.priority)}>{t.priority}</Badge>
                </Td>
                <Td>{formatDate(t.dueDate)}</Td>
                <Td>
                  <Select
                    aria-label={`Status for ${t.title}`}
                    className="h-8 w-36 text-xs"
                    value={t.status}
                    onChange={(e) => updateStatus(t._id, e.target.value)}
                  >
                    <option value="todo">To Do</option>
                    <option value="in-progress">In Progress</option>
                    <option value="review">In Review</option>
                    <option value="done">Done</option>
                  </Select>
                </Td>
              </TableRow>
            ))
          )}
        </tbody>
      </DataTableWrapper>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Assign New Task"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tsk-title">Task Title</Label>
            <Input
              id="tsk-title"
              required
              value={formState.title}
              onChange={(e) =>
                setFormState({ ...formState, title: e.target.value })
              }
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tsk-prj">Project</Label>
              <Select
                id="tsk-prj"
                required
                value={formState.projectId}
                onChange={(e) =>
                  setFormState({ ...formState, projectId: e.target.value })
                }
              >
                {projects.length === 0 ? (
                  <option value="">Create a project first</option>
                ) : (
                  projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.code})
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tsk-emp">Assignee</Label>
              <Select
                id="tsk-emp"
                required
                value={formState.assigneeId}
                onChange={(e) =>
                  setFormState({ ...formState, assigneeId: e.target.value })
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
              <Label htmlFor="tsk-pri">Priority</Label>
              <Select
                id="tsk-pri"
                value={formState.priority}
                onChange={(e) =>
                  setFormState({ ...formState, priority: e.target.value })
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tsk-due">Due Date</Label>
              <Input
                id="tsk-due"
                type="date"
                value={formState.dueDate}
                onChange={(e) =>
                  setFormState({ ...formState, dueDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tsk-desc">Description</Label>
            <Textarea
              id="tsk-desc"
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
            <Button type="submit" disabled={projects.length === 0}>
              Create Task
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
