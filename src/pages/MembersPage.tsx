import { ArrowRight, ImagePlus, ShieldAlert, Sparkles, UserRound, Users } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { WarningForm } from "../components/forms/WarningForm";
import { ProfilePhotoEditor } from "../components/features/ProfilePhotoEditor";
import { PageHeader } from "../components/layout";
import { Avatar, Badge, Button, Card, CardContent, Modal, useToast } from "../components/ui";
import { FaceVerificationCancelledError, useFaceVerification } from "../facial";
import { useAppStore } from "../hooks/useAppStore";
import { addWarningRequest, executeAdminPhotoOperation } from "../services/operationService";
import type { Member } from "../types";
import { formatRelativeTime } from "../utils";

export function MembersPage() {
  const { members, ranking, performVerifiedOperation, refresh } = useAppStore();
  const { member: actor, refreshUser } = useAuth();
  const { requireFaceVerification } = useFaceVerification();
  const toast = useToast();
  const [warningTarget, setWarningTarget] = useState<Member | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoTarget, setPhotoTarget] = useState<Member | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const changePhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file && photoTarget) setPhotoFile(file);
  };

  const savePhoto = async (foto: string) => {
    const target = photoTarget;
    if (!target) return;
    setSavingPhoto(true);
    try {
      await executeAdminPhotoOperation(target.id, foto);
      await refresh();
      if (target.id === actor?.id) await refreshUser();
      setPhotoFile(null);
      toast.success("Foto atualizada.");
    } finally { setSavingPhoto(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Membros" description="Os quatro responsáveis por manter o grupo atualizado." />

      <div className="grid gap-4 md:grid-cols-2">
        {members.map((member) => {
          const stats = ranking.find((item) => item.id === member.id);
          return (
            <Card key={member.id} className="overflow-hidden transition hover:border-emerald-200 hover:shadow-soft">
              <CardContent>
                <div className="flex items-start gap-4">
                  <Avatar name={member.nome} src={member.foto} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase text-gray-400">#{stats?.posicao ?? "-"} no placar</p>
                        <h2 className="mt-1 truncate text-lg font-bold text-gray-950">{member.nome}</h2>
                      </div>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500">
                        <UserRound className="size-4.5" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge tone="accent"><Sparkles className="mr-1 size-3" />{stats?.totalAtualizacoes ?? 0} ATT</Badge>
                      <Badge tone={(stats?.totalAdvertencias ?? 0) > 0 ? "warning" : "neutral"}><ShieldAlert className="mr-1 size-3" />{stats?.totalAdvertencias ?? 0} ADV</Badge>
                    </div>
                    <p className="mt-3 text-xs text-gray-500">
                      Última atualização: {stats?.ultimaAtualizacao ? formatRelativeTime(stats.ultimaAtualizacao.dataHora) : "nenhuma ainda"}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-col gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                  {actor?.role === "admin" && <Button size="sm" variant="ghost" leadingIcon={<ImagePlus className="size-4" />} disabled={savingPhoto} onClick={() => { setPhotoTarget(member); setTimeout(() => photoInput.current?.click(), 0); }}>
                    Foto
                  </Button>}
                  <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" leadingIcon={<ShieldAlert className="size-4" />} onClick={() => setWarningTarget(member)}>
                    Advertir
                  </Button>
                  <Link to={`/membros/${member.id}`} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50">
                    Ver perfil <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void changePhoto(event)} />
      <ProfilePhotoEditor file={photoFile} onCancel={() => { setPhotoFile(null); setPhotoTarget(null); }} onSave={savePhoto} />

      <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
        <Users className="size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>{members.length} membros cadastrados no grupo.</span>
      </div>

      <Modal open={Boolean(warningTarget)} onOpenChange={(open) => !open && setWarningTarget(null)} title="Adicionar advertência" description={warningTarget ? `Advertência para ${warningTarget.nome}.` : undefined} size="lg">
        {warningTarget && (
          <WarningForm
            members={members}
            actor={actor!}
            memberId={warningTarget.id}
            onCancel={() => setWarningTarget(null)}
            onSubmit={async (warning) => {
              const request = addWarningRequest(warning);
              try {
                const proof = await requireFaceVerification(request);
                await performVerifiedOperation(request, proof);
                setWarningTarget(null);
                toast.success("Advertência adicionada.");
              } catch (operationError) {
                if (operationError instanceof FaceVerificationCancelledError) return;
                throw operationError;
              }
            }}
          />
        )}
      </Modal>
    </div>
  );
}
