import { redirect } from "next/navigation";
import { getNonGstSession } from "@/lib/auth/non-gst";
import { NonGstDeskClient } from "@/components/non-gst/desk-client";

export const dynamic = "force-dynamic";

/** Without-GST dashboard. Has its own login and is not linked from the main app. */
export default async function NonGstDeskPage() {
  const session = await getNonGstSession();
  if (!session) redirect("/non-gst/login");
  return <NonGstDeskClient
      email={session.email}
      expiresAt={session.expiresAt.toISOString()}
      isStarter={session.isStarter}
    />;
}
