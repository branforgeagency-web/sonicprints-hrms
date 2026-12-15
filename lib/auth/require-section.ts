import { AuthError, requireAuth, type SessionPayload } from "@/lib/auth/session";
import { getAccessMatrix } from "@/lib/permissions/access-control";
import type { SidebarSectionKey } from "@/lib/permissions/sidebar";

/**
 * API guard driven by Access Control: passes when the signed-in role has at
 * least one of the given sidebar sections turned on (admin always passes).
 */
export async function requireSection(
  keys: SidebarSectionKey | readonly SidebarSectionKey[]
): Promise<SessionPayload> {
  const session = await requireAuth();
  if (session.role === "admin") return session;
  const { matrix } = await getAccessMatrix();
  const list: readonly SidebarSectionKey[] = typeof keys === "string" ? [keys] : keys;
  if (!list.some((k) => matrix[k]?.includes(session.role))) {
    throw new AuthError("This section is not enabled for your role", 403);
  }
  return session;
}
