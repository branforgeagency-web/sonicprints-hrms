import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/session";
import { AppError } from "@/lib/utils/errors";

export function handleApiError(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: error.issues[0]?.message || "Validation failed",
        details: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof error === "object" && error !== null) {
    const e = error as { code?: number; name?: string; message?: string };
    if (e.code === 11000) {
      return NextResponse.json(
        { error: "A record with this unique identifier already exists" },
        { status: 409 }
      );
    }
    if (e.name === "CastError") {
      return NextResponse.json({ error: "Invalid ID or value supplied" }, { status: 400 });
    }
    if (e.name === "ValidationError") {
      return NextResponse.json({ error: e.message || "Validation failed" }, { status: 400 });
    }
  }
  // Unexpected errors: log details on the server, never leak internals to the client.
  console.error("[API Error]", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
