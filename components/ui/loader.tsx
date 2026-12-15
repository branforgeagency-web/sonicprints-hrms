import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Loader({
  label = "Loading...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center justify-center gap-2 py-8 text-sm text-[#5c665e]", className)}
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="h-4 w-4 animate-spin text-[#b85a14]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
