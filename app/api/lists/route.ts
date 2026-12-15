import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/utils/api-response";
import { LIST_CONFIG } from "@/lib/lists";
import { addListValue, canAdd, getList, isListKind } from "@/services/lists.service";

/** GET /api/lists?kinds=department,designation → values for each list, and whether you may add. */
export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const kinds = (new URL(request.url).searchParams.get("kinds") ?? "").split(",").filter(isListKind);
    const entries = await Promise.all(
      kinds.map(async (k) => [k, { title: LIST_CONFIG[k].title, canAdd: canAdd(k, session.role), options: await getList(k) }] as const)
    );
    return NextResponse.json({ lists: Object.fromEntries(entries) });
  } catch (error) {
    return handleApiError(error);
  }
}

const addSchema = z.object({ kind: z.string(), label: z.string().trim().min(1, "Enter a name").max(60) });

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const { kind, label } = addSchema.parse(await request.json());
    if (!isListKind(kind)) return NextResponse.json({ error: "Unknown list" }, { status: 400 });
    const option = await addListValue(kind, label, session.role);
    return NextResponse.json({ option }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
