/**
 * Business-date helpers. Attendance, leave and dashboards work on the company's
 * local calendar day (default Asia/Kolkata), not the server's timezone or UTC.
 * A "business date" is stored as UTC midnight of the local calendar date.
 */
export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

/** Weekly off days (0 = Sunday … 6 = Saturday). Used for leave and payroll day counts. */
export const WEEKLY_OFF_DAYS: readonly number[] = [0];

/** Hour (local) after which a check-in is marked "late". */
export const LATE_AFTER_HOUR = 10;

function localParts(date: Date, timeZone = APP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** UTC-midnight Date representing the local calendar day of `date`. */
export function businessDate(date: Date = new Date()): Date {
  const p = localParts(date);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

/** Parse a "YYYY-MM-DD" string into a business date (UTC midnight). */
export function parseBusinessDate(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? d : businessDate(d);
}

/** Local hour (0-23) of an instant in the company timezone. */
export function localHour(date: Date = new Date()): number {
  return localParts(date).hour;
}

/** Convert a local date ("YYYY-MM-DD") + time ("HH:mm") in the company timezone to a UTC instant. */
export function zonedDateTimeToUtc(dateStr: string, timeStr: string): Date {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const [h, mi] = timeStr.split(":").map(Number);
  if ([y, mo, d, h, mi].some((n) => Number.isNaN(n))) return new Date(NaN);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Work out the timezone offset at that moment and correct for it.
  const p = localParts(new Date(guess));
  const asLocal = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = asLocal - guess;
  return new Date(guess - offset);
}

/** Count working days (excluding weekly offs) between two business dates, inclusive. */
export function countWorkingDays(start: Date, end: Date): number {
  let count = 0;
  const cur = new Date(start.getTime());
  while (cur.getTime() <= end.getTime()) {
    if (!WEEKLY_OFF_DAYS.includes(cur.getUTCDay())) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
