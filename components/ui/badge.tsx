import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
  {
    variants: {
      variant: {
        default: "bg-[#fdf3eb] text-[#9a480d] border border-[#f3d5bc]",
        success: "bg-emerald-50 text-emerald-800 border border-emerald-200",
        warning: "bg-amber-50 text-amber-800 border border-amber-200",
        destructive: "bg-red-50 text-red-700 border border-red-200",
        secondary: "bg-[#f3f1ec] text-[#0d1f14] border border-[#e5e2dc]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export function statusVariant(
  status: string
): "default" | "success" | "warning" | "destructive" | "secondary" {
  const s = status.toLowerCase();
  if (["active", "present", "approved", "paid", "completed", "delivered", "done", "reimbursed"].includes(s)) {
    return "success";
  }
  if (["pending", "in-production", "in-progress", "review", "planning", "draft", "late", "half-day", "on-leave", "sent", "prospect"].includes(s)) {
    return "warning";
  }
  if (["rejected", "cancelled", "terminated", "resigned", "absent", "overdue", "urgent"].includes(s)) {
    return "destructive";
  }
  return "secondary";
}
