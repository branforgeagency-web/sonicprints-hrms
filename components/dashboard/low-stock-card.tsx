import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getLowStockItems } from "@/services/stock.service";

const fmt = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n);

/** Server component: materials at or below their reorder level (Admin & Manager dashboards). */
export async function LowStockCard() {
  let items: Awaited<ReturnType<typeof getLowStockItems>> = [];
  try {
    items = await getLowStockItems(8);
  } catch (error) {
    console.error("[LowStockCard] failed to load", error);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          Low Stock Alerts
        </CardTitle>
        <Link href="/stock" className="text-sm font-medium text-[#b85a14] hover:underline">
          View stock
        </Link>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">All materials are above their reorder levels.</p>
        ) : (
          <ul className="divide-y divide-[#f0ede6]">
            {items.map((i) => (
              <li key={String(i._id)} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <div className="font-medium">{i.name}</div>
                  <div className="font-mono text-xs text-slate-500">{i.sku}</div>
                </div>
                <div className="text-right">
                  <div className="tabular-nums">
                    {fmt(i.currentQty)} {i.unit}
                    <span className="text-xs text-slate-500"> / reorder at {fmt(i.reorderLevel)}</span>
                  </div>
                  {i.currentQty <= 0 ? (
                    <Badge variant="destructive">Out of stock</Badge>
                  ) : (
                    <Badge variant="warning">Low</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
