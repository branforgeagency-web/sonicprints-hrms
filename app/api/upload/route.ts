import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { saveUploadedFile } from "@/lib/utils/upload";
import { handleApiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  try {
    await requireAuth();
    const formData = await request.formData();
    const file = formData.get("file");
    const subfolder = String(formData.get("subfolder") || "receipts");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const result = await saveUploadedFile(file, subfolder);
    return NextResponse.json({ file: result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
