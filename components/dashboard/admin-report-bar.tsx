"use client";

import * as React from "react";
import { toast } from "sonner";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadExecutiveReportPDF } from "@/lib/utils/report-pdf";
import type { ExecutiveReportData } from "@/services/executive-report.service";

const ymdLocal = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export function AdminReportBar() {
  const now = React.useMemo(() => new Date(), []);
  const [from, setFrom] = React.useState(() => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`);
  const [to, setTo] = React.useState(() => ymdLocal(now));
  const [busy, setBusy] = React.useState(false);

  function setPreset(kind: "this-month" | "first-half" | "last-month" | "today") {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth();
    if (kind === "today") {
      const t = ymdLocal(d);
      setFrom(t);
      setTo(t);
    } else if (kind === "first-half") {
      const ym = `${y}-${String(m + 1).padStart(2, "0")}`;
      setFrom(`${ym}-01`);
      setTo(`${ym}-15`);
    } else if (kind === "this-month") {
      setFrom(`${y}-${String(m + 1).padStart(2, "0")}-01`);
      setTo(ymdLocal(d));
    } else {
      const first = new Date(y, m - 1, 1);
      const last = new Date(y, m, 0);
      setFrom(ymdLocal(first));
      setTo(ymdLocal(last));
    }
  }

  async function handleDownload() {
    if (!from || !to) return toast.error("Select both From and To dates");
    if (from > to) return toast.error("From date must be on or before To date");
    setBusy(true);
    try {
      const res = await fetch(`/api/dashboard/report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not generate report");
        return;
      }
      downloadExecutiveReportPDF(json as ExecutiveReportData);
      toast.success("PDF report downloaded");
    } catch {
      toast.error("Could not generate report");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e5e2dc] bg-white px-3 py-2.5 shadow-2xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPreset("this-month")}
          className="rounded-md bg-[#f5f3ee] px-2 py-1 text-xs font-medium text-[#0d1f14] hover:bg-[#e8e4dc] cursor-pointer"
        >
          This Month
        </button>
        <button
          type="button"
          onClick={() => setPreset("first-half")}
          className="rounded-md bg-[#f5f3ee] px-2 py-1 text-xs font-medium text-[#0d1f14] hover:bg-[#e8e4dc] cursor-pointer"
        >
          1st – 15th
        </button>
        <button
          type="button"
          onClick={() => setPreset("last-month")}
          className="rounded-md bg-[#f5f3ee] px-2 py-1 text-xs font-medium text-[#0d1f14] hover:bg-[#e8e4dc] cursor-pointer"
        >
          Last Month
        </button>
        <button
          type="button"
          onClick={() => setPreset("today")}
          className="rounded-md bg-[#f5f3ee] px-2 py-1 text-xs font-medium text-[#0d1f14] hover:bg-[#e8e4dc] cursor-pointer"
        >
          Today
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-[#5c665e]">
          From
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-36 text-xs" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-[#5c665e]">
          To
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-36 text-xs" />
        </label>
        <Button size="sm" onClick={handleDownload} disabled={busy}>
          <FileDown className="h-4 w-4" />
          {busy ? "Generating…" : "Download PDF Report"}
        </Button>
      </div>
    </div>
  );
}
