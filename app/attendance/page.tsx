import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { AttendanceClient } from "@/components/modules/attendance-client";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  let employees: Array<{ _id: string; name: string; employeeCode: string; department?: string }> = [];
  if (["admin", "hr", "manager"].includes(session.role)) {
    await connectDB();
    const list = await Employee.find({ status: "active" })
      .select("name employeeCode department")
      .sort({ name: 1 })
      .lean();
    employees = JSON.parse(JSON.stringify(list));
  }

  return (
    <AuthenticatedShell routePath="/attendance">
      <AttendanceClient currentUserRole={session.role} employees={employees} />
    </AuthenticatedShell>
  );
}
