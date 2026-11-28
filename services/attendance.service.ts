import { connectDB } from "@/lib/mongodb/connect";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { AppError } from "@/lib/utils/errors";
import {
  LATE_AFTER_HOUR,
  addDays,
  businessDate,
  localHour,
  parseBusinessDate,
  zonedDateTimeToUtc,
} from "@/lib/utils/dates";
import mongoose from "mongoose";

/** Longest shift we accept when closing yesterday's open check-in after midnight. */
const MAX_SHIFT_HOURS = 20;

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function listAttendance(filters?: {
  employeeId?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};

  if (filters?.employeeId && mongoose.isValidObjectId(filters.employeeId)) {
    query.employee = filters.employeeId;
  }
  if (filters?.status && filters.status !== "all") {
    query.status = String(filters.status);
  }
  if (filters?.startDate || filters?.endDate) {
    const dateFilter: Record<string, Date> = {};
    if (filters.startDate) dateFilter.$gte = parseBusinessDate(filters.startDate);
    if (filters.endDate) dateFilter.$lte = parseBusinessDate(filters.endDate);
    query.date = dateFilter;
  }

  return Attendance.find(query)
    .populate("employee", "name employeeCode department designation")
    .sort({ date: -1, createdAt: -1 })
    .limit(500)
    .lean();
}

/**
 * Today's record, or — for night shifts that crossed midnight — yesterday's record
 * that has a check-in but no check-out yet.
 */
export async function findCurrentAttendance(employeeId: string) {
  await connectDB();
  const today = businessDate();
  const todayRecord = await Attendance.findOne({ employee: employeeId, date: today });
  if (todayRecord) return todayRecord;

  const open = await Attendance.findOne({
    employee: employeeId,
    date: addDays(today, -1),
    checkIn: { $exists: true, $ne: null },
    $or: [{ checkOut: { $exists: false } }, { checkOut: null }],
  });
  if (open?.checkIn && Date.now() - open.checkIn.getTime() <= MAX_SHIFT_HOURS * 3600 * 1000) {
    return open;
  }
  return null;
}

export async function checkInEmployee(employeeId: string, notes = "") {
  await connectDB();
  const today = businessDate();
  const now = new Date();

  const existing = await Attendance.findOne({ employee: employeeId, date: today });
  if (existing && existing.checkIn) {
    throw new AppError("Already checked in for today.");
  }

  const status = localHour(now) >= LATE_AFTER_HOUR ? "late" : "present";

  if (existing) {
    existing.checkIn = now;
    existing.status = status;
    if (notes) existing.notes = notes;
    await existing.save();
    return existing.toObject();
  }

  try {
    const record = await Attendance.create({
      employee: employeeId,
      date: today,
      checkIn: now,
      status,
      notes,
    });
    return record.toObject();
  } catch (error) {
    // Double-click / two tabs: the unique index rejects the second insert.
    if ((error as { code?: number }).code === 11000) {
      throw new AppError("Already checked in for today.");
    }
    throw error;
  }
}

export async function checkOutEmployee(employeeId: string, notes = "") {
  await connectDB();
  const now = new Date();

  const existing = await findCurrentAttendance(employeeId);
  if (!existing || !existing.checkIn) {
    throw new AppError("No check-in found for today.");
  }
  if (existing.checkOut) {
    throw new AppError("Already checked out for today.");
  }

  existing.checkOut = now;
  const diffMs = now.getTime() - existing.checkIn.getTime();
  existing.totalHours = Math.max(0, round2(diffMs / (1000 * 60 * 60)));
  if (existing.totalHours < 4 && existing.totalHours > 0) {
    existing.status = "half-day";
  }
  if (notes) existing.notes = notes;
  await existing.save();
  return existing.toObject();
}

export async function recordManualAttendance(input: {
  employeeId: string;
  date: string;
  status: "present" | "absent" | "half-day" | "late" | "remote";
  checkIn?: string;
  checkOut?: string;
  notes?: string;
}) {
  await connectDB();
  if (!mongoose.isValidObjectId(input.employeeId) || !(await Employee.exists({ _id: input.employeeId }))) {
    throw new AppError("Employee not found.", 404);
  }

  const dateObj = parseBusinessDate(input.date);
  if (Number.isNaN(dateObj.getTime())) {
    throw new AppError("Invalid date.");
  }
  if (dateObj.getTime() > businessDate().getTime()) {
    throw new AppError("Cannot record attendance for a future date.");
  }

  const dateStr = dateObj.toISOString().slice(0, 10);
  const checkInDate = input.checkIn ? zonedDateTimeToUtc(dateStr, input.checkIn) : undefined;
  let checkOutDate = input.checkOut ? zonedDateTimeToUtc(dateStr, input.checkOut) : undefined;

  if (checkInDate && Number.isNaN(checkInDate.getTime())) throw new AppError("Invalid check-in time.");
  if (checkOutDate && Number.isNaN(checkOutDate.getTime())) throw new AppError("Invalid check-out time.");

  // Check-out earlier than check-in means the shift ended after midnight.
  if (checkInDate && checkOutDate && checkOutDate <= checkInDate) {
    checkOutDate = new Date(checkOutDate.getTime() + 24 * 3600 * 1000);
  }

  let totalHours = 0;
  if (checkInDate && checkOutDate) {
    totalHours = Math.max(0, round2((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60)));
  }

  const update: Record<string, unknown> = {
    employee: input.employeeId,
    date: dateObj,
    status: input.status,
    totalHours,
    notes: input.notes ?? "",
  };
  const unset: Record<string, 1> = {};
  if (checkInDate) update.checkIn = checkInDate;
  else unset.checkIn = 1;
  if (checkOutDate) update.checkOut = checkOutDate;
  else unset.checkOut = 1;

  return Attendance.findOneAndUpdate(
    { employee: input.employeeId, date: dateObj },
    Object.keys(unset).length ? { $set: update, $unset: unset } : { $set: update },
    { upsert: true, new: true, runValidators: true }
  ).lean();
}
