import { ShieldAlert, Trash2, UserRoundCheck } from "lucide-react";

import type { Member, Warning } from "../../types";
import { formatDateTime } from "../../utils";
import { Avatar, IconButton } from "../ui";

interface WarningItemProps {
  warning: Warning;
  member?: Member | null;
  appliedBy?: Member | null;
  onDelete?: (warning: Warning) => void;
}

export function WarningItem({ warning, member, appliedBy, onDelete }: WarningItemProps) {
  return (
    <article className="border-b border-gray-100 py-5 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
          <ShieldAlert className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-gray-950">Advertência para {member?.nome ?? "Membro"}</p>
              <p className="mt-1 text-xs text-gray-500">{formatDateTime(warning.dataHora)}</p>
            </div>
            {onDelete && <IconButton label="Remover advertência" size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => onDelete(warning)} />}
          </div>
          <p className="mt-3 text-sm leading-6 text-gray-700">{warning.motivo}</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
            <Avatar name={appliedBy?.nome ?? "Membro"} src={appliedBy?.foto} size="xs" />
            <UserRoundCheck className="size-3.5" aria-hidden="true" />
            Aplicada por {appliedBy?.nome ?? "Membro do grupo"}
          </div>
        </div>
      </div>
    </article>
  );
}
