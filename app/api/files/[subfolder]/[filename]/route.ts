import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { getUploadRoot } from "@/lib/utils/upload";
import { connectDB } from "@/lib/mongodb/connect";
import { Expense } from "@/models/Expense";

export async function GET(
  _request: Request,
  context: { params: Promise<{ subfolder: string; filename: string }> }
) {
  try {
    const session = await requireAuth();
    const { subfolder, filename } = await context.params;
    const safeSub = subfolder.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeName = path.basename(filename);

    // Admin / HR / Manager can open any file. Others only files attached to their own expenses.
    if (!["admin", "hr", "manager"].includes(session.role)) {
      await connectDB();
      const owns = await Expense.exists({
        submittedBy: session.employeeId,
        receiptUrl: `/api/files/${safeSub}/${safeName}`,
      });
      if (!owns) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
    }

    const root = getUploadRoot();
    const targetPath = path.join(root, safeSub, safeName);
    if (!targetPath.startsWith(root)) {
      return NextResponse.json({ error: "Invalid path" }, { status: 400 });
    }

    const data = await fs.readFile(targetPath);
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${safeName}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
