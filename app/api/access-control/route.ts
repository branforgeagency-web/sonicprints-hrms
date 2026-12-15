import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { applyAccessChanges, getAccessMatrix } from "@/lib/permissions/access-control";
import {
  SIDEBAR_SECTIONS,
  SIDEBAR_SECTION_KEYS,
  visibleSectionKeys,
} from "@/lib/permissions/sidebar";
import { USER_ROLES, type UserRole } from "@/lib/permissions/roles";

const patchSchema = z.object({
  changes: z
    .array(
      z.object({
        section: z.enum(SIDEBAR_SECTION_KEYS as [string, ...string[]]),
        role: z.enum(USER_ROLES as unknown as [string, ...string[]]),
        enabled: z.boolean(),
      })
    )
    .min(1, "No changes sent")
    .max(200),
});

/**
 * GET: admin → full matrix + section definitions; others → only the section
 * keys their own role can see.
 */
export async function GET() {
  try {
    const session = await requireAuth();
    const { matrix, updatedAt } = await getAccessMatrix();
    if (session.role !== "admin") {
      return NextResponse.json({ visible: visibleSectionKeys(matrix, session.role) });
    }
    return NextResponse.json({
      roles: USER_ROLES,
      sections: SIDEBAR_SECTIONS,
      matrix,
      updatedAt,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH (admin): turn sections on or off for roles.
 * Body: { changes: [{ section: "payroll", role: "manager", enabled: true }, ...] }
 * Whatever the admin sends is saved. The only fixed cells (Admin column,
 * Dashboard, Access Control) are quietly kept as they are, never an error.
 * Returns the full matrix after the change.
 */
export async function PATCH(request: Request) {
  try {
    const session = await requireRoles(["admin"]);
    const { changes } = patchSchema.parse(await request.json());

    const result = await applyAccessChanges(
      changes.map((c) => ({
        section: c.section as (typeof SIDEBAR_SECTION_KEYS)[number],
        role: c.role as UserRole,
        enabled: c.enabled,
      })),
      session.employeeId
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
