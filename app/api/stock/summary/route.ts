import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth/require-section";
import { handleApiError } from "@/lib/utils/api-response";
import { getLowStockItems, getStockSummary } from "@/services/stock.service";

export async function GET() {
  try {
    await requireSection("stock");
    const [summary, lowStock] = await Promise.all([getStockSummary(), getLowStockItems(20)]);
    return NextResponse.json({ summary, lowStock });
  } catch (error) {
    return handleApiError(error);
  }
}
