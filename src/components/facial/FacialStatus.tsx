import { CheckCircle2, ShieldAlert } from "lucide-react";

import { cn } from "../ui/cn";

export interface FacialStatusProps {
  registered: boolean;
  compact?: boolean;
  className?: string;
}

export function FacialStatus({
  registered,
  compact = false,
  className,
}: FacialStatusProps) {
  const Icon = registered ? CheckCircle2 : ShieldAlert;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold",
        compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-sm",
        registered
          ? "bg-emerald-50 text-emerald-700"
          : "bg-amber-50 text-amber-700",
        className,
      )}
    >
      <Icon className={compact ? "size-3.5" : "size-4"} aria-hidden="true" />
      {registered ? "Facial cadastrada" : "Facial não cadastrada"}
    </span>
  );
}

