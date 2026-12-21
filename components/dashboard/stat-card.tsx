import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accentClass = "bg-[#fdf3eb] text-[#b85a14]",
  onClick,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
  onClick?: () => void;
}) {
  const content = (
    <CardContent className="flex items-start justify-between p-5">
      <div className="space-y-1 text-left">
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
      <div className={cn("shrink-0 rounded-xl p-2.5", accentClass)}>{icon}</div>
    </CardContent>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group block w-full cursor-pointer rounded-xl text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b85a14] focus-visible:ring-offset-2"
      >
        <Card className="h-full border-[#e5e2dc] transition group-hover:border-[#b85a14]/50 group-hover:shadow-md">
          {content}
        </Card>
      </button>
    );
  }

  return (
    <Card className="border-[#e5e2dc]">
      {content}
    </Card>
  );
}
