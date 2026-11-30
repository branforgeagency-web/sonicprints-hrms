import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb/connect";
import { ProtectedSection } from "@/models/ProtectedSection";
import { getJwtSecret } from "@/lib/auth/token";
import { AuthError } from "@/lib/auth/session";

/**
 * Without-GST billing lives in a completely separate area (/non-gst) with its own
 * email + password. It does not use, and is not visible from, the main staff login.
 * Only a manager can set or reset those credentials (by confirming their own staff login).
 */
export const NON_GST_KEY = "non-gst";
export const NON_GST_COOKIE = "sp_ngst";
export const NON_GST_SESSION_SECONDS = 8 * 60 * 60;

/** Mongo filter for invoices that belong to the main app (old invoices may lack invoiceType). */
export const NOT_NON_GST = { invoiceType: { $ne: "without-gst" } } as const;

/**
 * Starter login from .env (NON_GST_STARTER_EMAIL / NON_GST_STARTER_PASSWORD).
 * Used only until the first real login is saved; after that these values are ignored.
 */
export function getStarterCredentials() {
  const email = process.env.NON_GST_STARTER_EMAIL?.trim().toLowerCase();
  const password = process.env.NON_GST_STARTER_PASSWORD;
  if (!email || !password || password.length < 8) return null;
  return { email, password };
}

export async function getNonGstAccount() {
  await connectDB();
  return ProtectedSection.findOne({ key: NON_GST_KEY }).select("+passwordHash").lean();
}

export async function startNonGstSession(version: number) {
  const token = await new SignJWT({ scope: NON_GST_KEY, v: version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${NON_GST_SESSION_SECONDS}s`)
    .sign(getJwtSecret());
  const store = await cookies();
  store.set(NON_GST_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: NON_GST_SESSION_SECONDS,
  });
}

export async function endNonGstSession() {
  const store = await cookies();
  store.delete(NON_GST_COOKIE);
}

/**
 * The current Without-GST session, or null. A session dies when the credentials are
 * reset (version changes) or after 8 hours.
 */
export async function getNonGstSession(): Promise<{
  email: string;
  expiresAt: Date;
  isStarter: boolean;
} | null> {
  const store = await cookies();
  const token = store.get(NON_GST_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.scope !== NON_GST_KEY) return null;
    await connectDB();
    const account = await ProtectedSection.findOne({ key: NON_GST_KEY })
      .select("version email isStarter")
      .lean();
    if (!account || account.version !== payload.v) return null;
    return {
      email: account.email,
      expiresAt: new Date((payload.exp ?? 0) * 1000),
      isStarter: Boolean(account.isStarter),
    };
  } catch {
    return null;
  }
}

export async function requireNonGstSession() {
  const session = await getNonGstSession();
  if (!session) throw new AuthError("Please sign in to the Without-GST desk.", 401);
  return session;
}

export function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}
