import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";

export async function GET() {
  try {
    await connectDB();
    const count = await Employee.countDocuments();
    return NextResponse.json({ needsSetup: count === 0, dbConnected: true });
  } catch (error) {
    console.error("[Auth Status] DB connection failed", error);
    return NextResponse.json(
      {
        needsSetup: false,
        dbConnected: false,
        error: "Database unavailable. Check the server connection settings.",
      },
      { status: 500 }
    );
  }
}
