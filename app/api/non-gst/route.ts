import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/utils/api-response";
import { getNonGstAccount, getNonGstSession, getStarterCredentials } from "@/lib/auth/non-gst";

/** Whether the separate Without-GST login has been set up, and whether this browser is signed in. */
export async function GET() {
  try {
    const [account, session] = await Promise.all([getNonGstAccount(), getNonGstSession()]);
    return NextResponse.json({ isSet: Boolean(account) || Boolean(getStarterCredentials()), signedIn: Boolean(session) });
  } catch (error) {
    return handleApiError(error);
  }
}
