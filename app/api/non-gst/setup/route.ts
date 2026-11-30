import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { ProtectedSection } from "@/models/ProtectedSection";
import { handleApiError } from "@/lib/utils/api-response";
import { isRateLimited, resetRateLimit } from "@/lib/utils/rate-limit";
import { clientIp, NON_GST_KEY, startNonGstSession } from "@/lib/auth/non-gst";

const setupSchema = z
  .object({
    managerEmail: z.string().trim().toLowerCase().email("Enter your staff email"),
    managerPassword: z.string().min(1, "Enter your staff password"),
    email: z.string().trim().toLowerCase().email("Enter a valid email for the Without-GST login"),
    password: z.string().min(8, "Use at least 8 characters").max(100, "Password is too long"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "The two passwords don't match",
    path: ["confirmPassword"],
  });

/**
 * Set or reset the separate Without-GST login. Only a manager can do this, by confirming
 * their own staff email and password. Resetting signs everyone out of the Without-GST desk.
 */
export async function POST(request: Request) {
  try {
    const input = setupSchema.parse(await request.json());
    const limitKey = `non-gst-setup:${clientIp(request)}`;
    if (isRateLimited(limitKey, 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many wrong attempts. Try again in 15 minutes." },
        { status: 429 }
      );
    }

    await connectDB();
    const manager = await Employee.findOne({ email: input.managerEmail })
      .select("+passwordHash role status")
      .lean();
    const valid =
      manager &&
      manager.role === "manager" &&
      manager.status !== "terminated" &&
      manager.status !== "resigned" &&
      (await verifyPassword(input.managerPassword, manager.passwordHash));
    if (!valid) {
      return NextResponse.json(
        { error: "Only an active manager can do this. Check your staff email and password." },
        { status: 401 }
      );
    }
    if (input.email === input.managerEmail || (await verifyPassword(input.password, manager.passwordHash))) {
      return NextResponse.json(
        { error: "Use a different email and password from your staff login." },
        { status: 400 }
      );
    }
    resetRateLimit(limitKey);

    const account = await ProtectedSection.findOneAndUpdate(
      { key: NON_GST_KEY },
      {
        $set: {
          email: input.email,
          passwordHash: await hashPassword(input.password),
          isStarter: false,
          updatedBy: manager._id,
        },
        $inc: { version: 1 },
        $setOnInsert: { key: NON_GST_KEY },
      },
      { upsert: true, new: true, setDefaultsOnInsert: false }
    ).lean();

    await startNonGstSession(account!.version);
    return NextResponse.json({ saved: true });
  } catch (error) {
    return handleApiError(error);
  }
}
