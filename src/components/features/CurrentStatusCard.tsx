import {
  BookOpen,
  Clock3,
  Copy,
  MapPin,
  Plus,
  Radio,
  School,
} from "lucide-react";
import type { ReactNode } from "react";

import type { CurrentSnapshot, Member } from "../../types";
import { formatDateTime, formatRelativeTime } from "../../utils";
import { useNow } from "../../hooks/useNow";
import { Avatar, Badge, Button, Card, CardContent, cn } from "../ui";
import type { UpdatePhotoView } from "../../services/updatePhotoReadService";

interface CurrentStatusCardProps {
  snapshot: CurrentSnapshot;
  member?: Member | null;
  onNewUpdate: () => void;
  onCopy: () => void;
  photo?: UpdatePhotoView;
  onViewPhoto?: () => void;
}

function StatusField({
  icon,
  label,
  value,
  accent = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={cn("min-w-0 border-l-2 pl-3", accent ? "border-emerald-500" : "border-gray-200")}>
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-gray-400">
        {icon}
        {label}
      </div>
      <p className={cn("mt-1 truncate text-base font-bold", accent ? "text-emerald-700" : "text-gray-950")}>
        {value || "Não informado"}
      </p>
    </div>
  );
}

export function CurrentStatusCard({ snapshot, member, onNewUpdate, onCopy, photo, onViewPhoto }: CurrentStatusCardProps) {
  const now = useNow();
  const update = snapshot.update;

  return (
    <Card className="overflow-hidden border-gray-200 shadow-soft">
      <div className="border-b border-gray-100 bg-white px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Radio className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase text-gray-400">Atualização atual</p>
              <p className="text-sm font-semibold text-gray-800">Status do grupo agora</p>
            </div>
          </div>
          <Badge tone={update ? "success" : "neutral"}>
            <span className={cn("mr-1.5 size-1.5 rounded-full", update ? "bg-emerald-500" : "bg-gray-400")} />
            {update ? "Atualizado" : "Aguardando"}
          </Badge>
        </div>
      </div>

      <CardContent className="space-y-6">
        {update ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_clamp(112px,30vw,220px)] items-start gap-4 sm:grid-cols-[minmax(0,1fr)_200px] sm:gap-6">
              <div className={cn("min-w-0", !(photo && photo.updateId === update.id && photo.memberId === update.membroId && onViewPhoto) && "col-span-2")}>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <Radio className="size-4" aria-hidden="true" />
                  {update.tipo}
                </div>
                <h2 className="mt-2 break-words text-2xl font-bold leading-tight text-gray-950 sm:text-3xl">
                  {update.descricao || snapshot.aula || snapshot.local || update.tipo}
                </h2>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <StatusField icon={<BookOpen className="size-3.5" />} label="Aula" value={snapshot.aula} />
                  <StatusField icon={<School className="size-3.5" />} label="Sala atual" value={snapshot.sala} accent />
                  <StatusField icon={<MapPin className="size-3.5" />} label="Local" value={snapshot.local} />
                </div>
              </div>

              {photo && photo.updateId === update.id && photo.memberId === update.membroId && onViewPhoto && <button type="button" onClick={onViewPhoto} className="group col-start-2 row-start-1 aspect-square w-full overflow-hidden rounded-xl bg-gray-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500" aria-label="Ampliar foto da atualização atual" title="Ampliar foto">
                <img src={photo.thumbnailUrl} alt="Foto da atualização atual" loading="eager" fetchPriority="high" decoding="async" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
              </button>}
            </div>

            <div className="flex flex-col gap-4 rounded-lg bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={member?.nome ?? "Membro"} src={member?.foto} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    Atualizado por {member?.nome ?? "Membro do grupo"}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                    <span className="flex items-center gap-1 font-semibold text-emerald-700">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      {formatRelativeTime(update.dataHora, now)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateTime(update.dataHora)}</span>
                  </div>
                </div>
              </div>
              <Button variant="secondary" size="sm" leadingIcon={<Copy className="size-4" />} onClick={onCopy}>
                Copiar status
              </Button>
            </div>
          </>
        ) : (
          <div className="py-4 text-center sm:py-8">
            <span className="mx-auto flex size-14 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
              <Radio className="size-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-bold text-gray-950">O grupo ainda está quieto</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-gray-500">
              Nenhuma atualização registrada até agora.
            </p>
          </div>
        )}

        <Button fullWidth size="lg" leadingIcon={<Plus className="size-5" />} onClick={onNewUpdate}>
          Nova atualização
        </Button>
      </CardContent>
    </Card>
  );
}
