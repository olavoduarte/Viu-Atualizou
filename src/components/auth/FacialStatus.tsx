import { CircleCheck, TriangleAlert } from "lucide-react";

import { cn } from "../ui";

interface FacialStatusProps {
  registered: boolean;
  compact?: boolean;
  className?: string;
}

export function FacialStatus({
  registered,
  compact = false,
  className,
}: FacialStatusProps) {
  const Icon = registered ? CircleCheck : TriangleAlert;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        registered
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
          : "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {compact
        ? registered
          ? "Facial ativa"
          : "Sem facial"
        : registered
          ? "Facial cadastrada"
          : "Facial não cadastrada"}
    </span>
  );
}
