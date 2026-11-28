import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "@/lib/utils/errors";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const ALLOWED_SUBFOLDERS = new Set(["receipts", "avatars", "general"]);

/** Check the file's first bytes really match the claimed type (the browser-sent type can be faked). */
function matchesSignature(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === "image/webp") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
  if (mime === "application/pdf") return buf.subarray(0, 5).toString() === "%PDF-";
  return false;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export function getUploadRoot(): string {
  const configured = process.env.UPLOAD_DIR || "uploads";
  return path.resolve(process.cwd(), configured);
}

export async function saveUploadedFile(
  file: File,
  subfolder = "general"
): Promise<{ fileName: string; relativePath: string; size: number; mimeType: string }> {
  const ext = MIME_EXTENSIONS[file.type];
  if (!ext) {
    throw new AppError("Unsupported file type. Allowed: JPEG, PNG, WEBP, PDF.");
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError("File size exceeds 5MB limit.");
  }

  const safeSubfolder = ALLOWED_SUBFOLDERS.has(subfolder) ? subfolder : "general";
  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;

  const targetDir = path.join(getUploadRoot(), safeSubfolder);
  await fs.mkdir(targetDir, { recursive: true });

  const targetPath = path.join(targetDir, fileName);
  const resolvedRoot = getUploadRoot();
  if (!targetPath.startsWith(resolvedRoot)) {
    throw new AppError("Invalid file path");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!matchesSignature(buffer, file.type)) {
    throw new AppError("File content does not match its type. Upload a real JPEG, PNG, WEBP or PDF.");
  }
  await fs.writeFile(targetPath, buffer);

  return {
    fileName,
    relativePath: `/api/files/${safeSubfolder}/${fileName}`,
    size: file.size,
    mimeType: file.type,
  };
}
