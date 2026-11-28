import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import type { UserRole } from "@/lib/permissions/roles";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "./token";

export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Reads the session cookie AND re-checks the employee in the database, so that
 * role changes, terminations and deletions take effect immediately instead of
 * waiting for the 7-day token to expire. (proxy.ts uses token.ts only, so this
 * database check never runs in the proxy.)
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  try {
    const [{ connectDB }, { Employee }] = await Promise.all([
      import("@/lib/mongodb/connect"),
      import("@/models/Employee"),
    ]);
    await connectDB();
    const employee = await Employee.findById(payload.employeeId)
      .select("name email role department status")
      .lean();
    if (!employee) return null;
    if (employee.status === "terminated" || employee.status === "resigned") {
      return null;
    }
    return {
      ...payload,
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department,
    };
  } catch (error) {
    console.error("[Session] Failed to refresh session from database", error);
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("Authentication required", 401);
  }
  return session;
}

export async function requireRoles(
  allowedRoles: readonly UserRole[]
): Promise<SessionPayload> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.role)) {
    throw new AuthError("Insufficient permissions", 403);
  }
  return session;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}
