import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Leave } from "@/models/Leave";
import { leaveCreateSchema } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/utils/api-response";
import { Settings } from "@/models/Settings";
import { countWorkingDays, parseBusinessDate } from "@/lib/utils/dates";
import mongoose from "mongoose";
import { assertListValue } from "@/services/lists.service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const canViewAll = ["admin", "hr", "manager"].includes(session.role);

    const query: Record<string, unknown> = {};
    if (!canViewAll) {
      query.employee = session.employeeId;
    }
    if (status && status !== "all") {
      query.status = status;
    }

    const leaves = await Leave.find(query)
      .populate("employee", "name employeeCode department designation")
      .populate("reviewedBy", "name employeeCode")
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ leaves });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const input = leaveCreateSchema.parse(body);
    await assertListValue("leave-type", input.leaveType);

    const start = parseBusinessDate(input.startDate);
    const end = parseBusinessDate(input.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return NextResponse.json({ error: "Invalid leave dates" }, { status: 400 });
    }
    if (end < start) {
      return NextResponse.json(
        { error: "End date must be on or after start date" },
        { status: 400 }
      );
    }

    // Weekly offs (Sunday) are not counted as leave days.
    const days = countWorkingDays(start, end);
    if (days === 0) {
      return NextResponse.json(
        { error: "The selected dates fall only on weekly off days." },
        { status: 400 }
      );
    }

    await connectDB();

    const overlapping = await Leave.exists({
      employee: session.employeeId,
      status: { $in: ["pending", "approved"] },
      startDate: { $lte: end },
      endDate: { $gte: start },
    });
    if (overlapping) {
      return NextResponse.json(
        { error: "You already have a pending or approved leave overlapping these dates." },
        { status: 409 }
      );
    }

    if (input.leaveType === "annual") {
      const settings = await Settings.findOne({ key: "global" }).lean();
      const allowance = settings?.defaultAnnualLeaveDays ?? 20;
      const year = start.getUTCFullYear();
      const [used] = await Leave.aggregate<{ total: number }>([
        {
          $match: {
            employee: new mongoose.Types.ObjectId(session.employeeId),
            leaveType: "annual",
            status: { $in: ["pending", "approved"] },
            startDate: {
              $gte: new Date(Date.UTC(year, 0, 1)),
              $lt: new Date(Date.UTC(year + 1, 0, 1)),
            },
          },
        },
        { $group: { _id: null, total: { $sum: "$days" } } },
      ]);
      const remaining = allowance - (used?.total ?? 0);
      if (days > remaining) {
        return NextResponse.json(
          {
            error: `Not enough annual leave balance. Remaining for ${year}: ${Math.max(0, remaining)} day(s), requested: ${days}.`,
          },
          { status: 400 }
        );
      }
    }

    const leave = await Leave.create({
      employee: session.employeeId,
      leaveType: input.leaveType,
      startDate: start,
      endDate: end,
      days,
      reason: input.reason,
      status: "pending",
    });

    const populated = await Leave.findById(leave._id)
      .populate("employee", "name employeeCode department designation")
      .lean();

    return NextResponse.json({ leave: populated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
