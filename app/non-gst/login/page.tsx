import { redirect } from "next/navigation";
import { getNonGstAccount, getNonGstSession, getStarterCredentials } from "@/lib/auth/non-gst";
import { NonGstLoginClient } from "@/components/non-gst/login-client";

export const dynamic = "force-dynamic";

export default async function NonGstLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ change?: string }>;
}) {
  const { change } = await searchParams;
  if (await getNonGstSession()) redirect("/non-gst");
  const account = await getNonGstAccount();
  return <NonGstLoginClient isSet={Boolean(account) || Boolean(getStarterCredentials())} startInSetup={change === "1"} />;
}
