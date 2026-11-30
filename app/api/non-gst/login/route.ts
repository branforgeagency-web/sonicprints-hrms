import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
import { ProtectedSection } from "@/models/ProtectedSection";
import { handleApiError } from "@/lib/utils/api-response";
import { isRateLimited, resetRateLimit } from "@/lib/utils/rate-limit";
import {
  clientIp,
  endNonGstSession,
  getNonGstAccount,
  getStarterCredentials,
  NON_GST_KEY,
  startNonGstSession,
} from "@/lib/auth/non-gst";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter the password").max(200),
});

export async function POST(request: Request) {
  try {
    const { email, password } = loginSchema.parse(await request.json());
    const limitKey = `non-gst-login:${clientIp(request)}`;
    if (isRateLimited(limitKey, 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many wrong attempts. Try again in 15 minutes." },
        { status: 429 }
      );
    }
    let account = await getNonGstAccount();

    // First ever sign-in: accept the starter login from .env and save it as the account.
    const starter = getStarterCredentials();
    if (!account && starter && starter.email === email && starter.password === password) {
      await ProtectedSection.updateOne(
        { key: NON_GST_KEY },
        {
          $setOnInsert: {
            key: NON_GST_KEY,
            email: starter.email,
            passwordHash: await hashPassword(starter.password),
            version: 1,
            isStarter: true,
          },
        },
        { upsert: true }
      );
      account = await getNonGstAccount();
    }

    const ok =
      account && account.email === email && (await verifyPassword(password, account.passwordHash));
    if (!account || !ok) {
      return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
    }
    resetRateLimit(limitKey);
    await startNonGstSession(account.version);
    return NextResponse.json({ signedIn: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    await endNonGstSession();
    return NextResponse.json({ signedIn: false });
  } catch (error) {
    return handleApiError(error);
  }
}
