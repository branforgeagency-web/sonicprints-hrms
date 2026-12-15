import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { removeListValue } from "@/services/lists.service";

/** Admin: remove a dropdown value that no record uses. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRoles(["admin"]);
    const { id } = await context.params;
    return NextResponse.json(await removeListValue(id));
  } catch (error) {
    return handleApiError(error);
  }
}
