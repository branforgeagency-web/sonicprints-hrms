"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, requireAuth } from "@/lib/auth/session";
import { checkInEmployee, checkOutEmployee } from "@/services/attendance.service";

export async function logoutAction() {
  await clearSessionCookie();
  redirect("/login");
}

export async function quickAttendanceAction(action: "check-in" | "check-out") {
  const session = await requireAuth();
  if (action === "check-in") {
    await checkInEmployee(session.employeeId);
  } else {
    await checkOutEmployee(session.employeeId);
  }
  revalidatePath("/dashboard/employee");
  revalidatePath("/attendance");
  return { success: true };
}
