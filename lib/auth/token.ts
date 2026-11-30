import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "../permissions/roles";

export const SESSION_COOKIE_NAME = "sp_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  employeeId: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
}

const DEV_FALLBACK_SECRET = "sonicprints-dev-only-secret-not-for-production-use";

export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 32) {
    return new TextEncoder().encode(secret);
  }
  if (process.env.NODE_ENV === "production") {
    // Never sign or accept tokens with a guessable secret in production.
    throw new Error(
      "JWT_SECRET must be set to a random string of at least 32 characters in production."
    );
  }
  return new TextEncoder().encode(DEV_FALLBACK_SECRET);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      employeeId: String(payload.employeeId ?? ""),
      email: payload.email,
      name: String(payload.name ?? ""),
      role: payload.role as UserRole,
      department: String(payload.department ?? ""),
    };
  } catch {
    return null;
  }
}
