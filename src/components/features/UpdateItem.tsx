import { BookOpen, Clock3, Image as ImageIcon, MapPin, Pencil, School, Trash2 } from "lucide-react";

import type { Member, Update } from "../../types";
import { formatDate, formatRelativeTime, formatTime } from "../../utils";
import { useNow } from "../../hooks/useNow";
import { Avatar, Badge, IconButton } from "../ui";
import type { UpdatePhotoView } from "../../services/updatePhotoReadService";

interface UpdateItemProps {
  update: Update;
  member?: Member | null;
  onEdit?: (update: Update) => void;
  onDelete?: (update: Update) => void;
  photo?: UpdatePhotoView;
  onViewPhoto?: (update: Update) => void;
}

export function UpdateItem({ update, member, onEdit, onDelete, photo, onViewPhoto }: UpdateItemProps) {
  const now = useNow();
  return (
    <article className="border-b border-gray-100 py-5 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start gap-3">
        <Avatar name={member?.nome ?? "Membro"} src={member?.foto} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold text-gray-950">{member?.nome ?? "Membro removido"}</p>
                <Badge tone="accent">{update.tipo}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                <span>{formatDate(update.dataHora)} às {formatTime(update.dataHora)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(update.dataHora, now)}</span>
              </div>
            </div>
            {(onEdit || onDelete) && (
              <div className="flex shrink-0 gap-1">
                {onEdit && <IconButton label="Editar atualização" size="sm" icon={<Pencil className="size-4" />} onClick={() => onEdit(update)} />}
                {onDelete && <IconButton label="Excluir atualização" size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => onDelete(update)} />}
              </div>
            )}
          </div>

          {update.descricao && <p className="mt-3 text-sm leading-6 text-gray-700">“{update.descricao}”</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-gray-600">
            {update.aula && <span className="flex items-center gap-1.5"><BookOpen className="size-3.5 text-gray-400" />{update.aula}</span>}
            {update.sala && <span className="flex items-center gap-1.5"><School className="size-3.5 text-gray-400" />{update.sala}</span>}
            {update.local && <span className="flex items-center gap-1.5"><MapPin className="size-3.5 text-gray-400" />{update.local}</span>}
            {!update.aula && !update.sala && !update.local && !update.descricao && <span className="flex items-center gap-1.5"><Clock3 className="size-3.5" />Atualização rápida</span>}
          </div>
          {photo?.updateId === update.id && photo.memberId === update.membroId && onViewPhoto && <button type="button" onClick={() => onViewPhoto(update)} className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-500"><ImageIcon className="size-4" aria-hidden="true" />Ver foto</button>}
        </div>
      </div>
    </article>
  );
}
