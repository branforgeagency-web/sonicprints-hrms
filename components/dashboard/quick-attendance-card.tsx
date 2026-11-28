"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn, LogOut, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusVariant } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

export function QuickAttendanceCard({
  todayAttendance,
}: {
  todayAttendance: {
    _id?: string;
    checkIn?: string;
    checkOut?: string;
    totalHours?: number;
    status?: string;
  } | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);

  async function handleAction(action: "check-in" | "check-out") {
    setLoading(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Attendance update failed");
        return;
      }
      toast.success(
        action === "check-in" ? "Checked in successfully" : "Checked out successfully"
      );
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  const hasCheckedIn = Boolean(todayAttendance?.checkIn);
  const hasCheckedOut = Boolean(todayAttendance?.checkOut);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#b85a14]" />
          Today&apos;s Attendance
        </CardTitle>
        {todayAttendance?.status && (
          <Badge variant={statusVariant(todayAttendance.status)}>
            {todayAttendance.status}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Check In</p>
            <p className="mt-0.5 font-medium text-slate-900">
              {todayAttendance?.checkIn ? formatDateTime(todayAttendance.checkIn) : "Not yet"}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Check Out</p>
            <p className="mt-0.5 font-medium text-slate-900">
              {todayAttendance?.checkOut ? formatDateTime(todayAttendance.checkOut) : "Not yet"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => handleAction("check-in")}
            disabled={loading || hasCheckedIn}
          >
            <LogIn className="h-4 w-4" />
            Check In
          </Button>
          <Button
            variant="outline"
            onClick={() => handleAction("check-out")}
            disabled={loading || !hasCheckedIn || hasCheckedOut}
          >
            <LogOut className="h-4 w-4" />
            Check Out
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
