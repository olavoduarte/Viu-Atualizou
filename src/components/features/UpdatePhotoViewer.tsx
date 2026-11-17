import { useEffect, useState } from "react";
import type { Member, Update } from "../../types";
import { signFullUpdatePhoto, type UpdatePhotoView } from "../../services/updatePhotoReadService";
import { formatDateTime } from "../../utils";
import { Modal } from "../ui";

interface Props {
  photo: UpdatePhotoView | null;
  update: Update | null;
  member?: Member | null;
  onClose: () => void;
}

type ImageState = { id: string; url?: string; error?: string };

export function UpdatePhotoViewer({ photo, update, member, onClose }: Props) {
  const [image, setImage] = useState<ImageState | null>(null);

  useEffect(() => {
    if (!photo || !update || photo.updateId !== update.id || photo.memberId !== update.membroId) return;
    let alive = true;
    void signFullUpdatePhoto(photo).then((url) => {
      if (alive) setImage({ id: photo.id, url });
    }).catch((cause: unknown) => {
      if (alive) setImage({ id: photo.id, error: cause instanceof Error ? cause.message : "Não foi possível abrir a foto." });
    });
    return () => { alive = false; };
  }, [photo, update]);

  const valid = Boolean(photo && update && photo.updateId === update.id && photo.memberId === update.membroId);
  const current = valid && image?.id === photo?.id ? image : null;

  return <Modal open={valid} onOpenChange={(open) => { if (!open) onClose(); }} title="Foto da atualização" size="xl">
    {update && <div className="space-y-4">
      {current?.error ? <p role="alert" className="text-sm text-red-600">{current.error}</p> : current?.url ? (
        <img src={current.url} alt={`Fotografia da atualização de ${member?.nome ?? "um membro"}`} loading="eager" fetchPriority="high" decoding="async" className="mx-auto max-h-[65dvh] w-full rounded-lg bg-gray-950 object-contain" onError={() => setImage({ id: photo!.id, error: "Não foi possível carregar a fotografia." })} />
      ) : <p role="status" className="py-10 text-center text-sm text-gray-500">Carregando fotografia...</p>}
      <div className="space-y-1 text-sm text-gray-700">
        <p className="font-semibold text-gray-950">{member?.nome ?? "Membro do grupo"} · {formatDateTime(update.dataHora)}</p>
        {update.descricao && <p className="break-words">{update.descricao}</p>}
        {update.local && <p>Local: {update.local}</p>}
      </div>
    </div>}
  </Modal>;
}
