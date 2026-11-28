import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accentClass = "bg-[#fdf3eb] text-[#b85a14]",
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
}) {
  return (
    <Card className="border-[#e5e2dc]">
      <CardContent className="flex items-start justify-between p-5">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-[#5c665e]">
            {title}
          </p>
          <p className="text-2xl font-bold tracking-tight text-[#0d1f14]">
            {value}
          </p>
          {subtitle && (
            <p className="text-xs text-[#5c665e]">{subtitle}</p>
          )}
        </div>
        <div className={cn("rounded-xl p-2.5", accentClass)}>{icon}</div>
      </CardContent>
    </Card>
  );
}
