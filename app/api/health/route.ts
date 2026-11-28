import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";

export async function GET() {
  try {
    const conn = await connectDB();
    return NextResponse.json({
      status: "ok",
      database: conn.connection.readyState === 1 ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[Health] DB connection failed", error);
    return NextResponse.json(
      {
        status: "error",
        message: "Database connection failed",
      },
      { status: 500 }
    );
  }
}
