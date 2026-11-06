import {
  ArrowLeft,
  Camera,
  History,
  ImageOff,
  ShieldAlert,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Link, useParams } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { UpdateItem, WarningItem } from "../components/features";
import { ProfilePhotoEditor } from "../components/features/ProfilePhotoEditor";
import { WarningForm } from "../components/forms/WarningForm";
import { PageHeader } from "../components/layout";
import { Avatar, Badge, Button, Card, CardContent, ConfirmDialog, EmptyState, Modal, cn, useToast } from "../components/ui";
import { FaceVerificationCancelledError, useFaceVerification } from "../facial";
import { useAppStore } from "../hooks/useAppStore";
import {
  addWarningRequest,
  deleteUpdateRequest,
  deleteWarningRequest,
  updateMemberPhotoRequest,
} from "../services/operationService";
import type { Update, Warning } from "../types";
import { formatDateTime, formatRelativeTime, sortUpdatesNewest } from "../utils";

type ProfileTab = "updates" | "warnings";

export function MemberProfilePage() {
  const { memberId } = useParams();
  const {
    members,
    updates,
    warnings,
    getMemberStats,
    performVerifiedOperation,
  } = useAppStore();
  const { member: actor, refreshUser } = useAuth();
  const { requireFaceVerification } = useFaceVerification();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<ProfileTab>("updates");
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [deletingWarning, setDeletingWarning] = useState<Warning | null>(null);
  const [deletingUpdate, setDeletingUpdate] = useState<Update | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const member = members.find((item) => item.id === memberId);
  const memberUpdates = useMemo(
    () => sortUpdatesNewest(updates.filter((update) => update.membroId === memberId)),
    [memberId, updates],
  );
  const memberWarnings = useMemo(
    () => [...warnings].filter((warning) => warning.membroId === memberId).sort((left, right) => new Date(right.dataHora).getTime() - new Date(left.dataHora).getTime()),
    [memberId, warnings],
  );

  if (!member) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={UserRound}
            title="Membro não encontrado"
            description="Este perfil não existe ou não está mais disponível."
            action={<Link to="/membros" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white"><ArrowLeft className="size-4" />Voltar aos membros</Link>}
          />
        </CardContent>
      </Card>
    );
  }

  const stats = getMemberStats(member.id);

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setPhotoFile(file);
  };

  const savePhoto = async (photo: string) => {
    setPhotoFile(null);
    setUploading(true);
    try {
      const request = updateMemberPhotoRequest(photo);
      const proof = await requireFaceVerification(request);
      await performVerifiedOperation(request, proof);
      await refreshUser();
      toast.success("Foto de perfil atualizada.");
    } catch (error) {
      if (error instanceof FaceVerificationCancelledError) return;
      toast.error("Não foi possível usar esta foto.", error instanceof Error ? error.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/membros" className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 hover:text-gray-900">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Membros
      </Link>

      <PageHeader
        title="Perfil"
        description="Estatísticas e atividade individual."
        actions={<Button variant="danger" leadingIcon={<ShieldAlert className="size-4" />} onClick={() => setWarningModalOpen(true)}>Adicionar advertência</Button>}
      />

      <Card className="overflow-hidden shadow-soft">
        <CardContent className="space-y-6">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            <Avatar name={member.nome} src={member.foto} size="xl" className="ring-4 ring-white shadow-md" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase text-emerald-700">Membro do grupo</p>
              <h1 className="mt-1 break-words text-2xl font-bold text-gray-950 sm:text-3xl">{member.nome}</h1>
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                <Badge tone="accent"><Sparkles className="mr-1 size-3.5" />{stats.totalAtualizacoes} ATT</Badge>
                <Badge tone={stats.totalAdvertencias ? "warning" : "neutral"}><ShieldAlert className="mr-1 size-3.5" />{stats.totalAdvertencias} {stats.totalAdvertencias === 1 ? "advertência" : "advertências"}</Badge>
              </div>
            </div>
            {actor?.id === member.id && (
            <div className="flex flex-wrap justify-center gap-2 sm:justify-end">
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handlePhoto} />
              <Button variant="secondary" loading={uploading} leadingIcon={<Camera className="size-4" />} onClick={() => fileInputRef.current?.click()}>
                {member.foto ? "Trocar foto" : "Adicionar foto"}
              </Button>
              {member.foto && (
                <Button variant="ghost" leadingIcon={<ImageOff className="size-4" />} onClick={async () => {
                  const request = updateMemberPhotoRequest(null);
                  try {
                    const proof = await requireFaceVerification(request);
                    await performVerifiedOperation(request, proof);
                    await refreshUser();
                    toast.success("Foto removida.");
                  } catch (operationError) {
                    if (operationError instanceof FaceVerificationCancelledError) return;
                    toast.error("Não foi possível remover a foto.", operationError instanceof Error ? operationError.message : undefined);
                  }
                }}>
                  Remover
                </Button>
              )}
            </div>
            )}
          </div>

          <div className="grid divide-y divide-gray-100 border-t border-gray-100 pt-1 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="py-4 sm:px-5 sm:first:pl-0">
              <p className="text-xs font-bold uppercase text-gray-400">Total de atualizações</p>
              <p className="mt-1 text-2xl font-bold text-gray-950">{stats.totalAtualizacoes}</p>
            </div>
            <div className="py-4 sm:px-5">
              <p className="text-xs font-bold uppercase text-red-700">Advertências</p>
              <p className="mt-1 text-2xl font-bold text-red-700">{stats.totalAdvertencias}</p>
            </div>
            <div className="py-4 sm:px-5 sm:last:pr-0">
              <p className="text-xs font-bold uppercase text-gray-400">Última atualização</p>
              <p className="mt-1 text-base font-bold text-gray-950">{stats.ultimaAtualizacao ? formatRelativeTime(stats.ultimaAtualizacao.dataHora) : "Nenhuma"}</p>
              {stats.ultimaAtualizacao && <p className="mt-0.5 text-xs text-gray-500">{formatDateTime(stats.ultimaAtualizacao.dataHora)}</p>}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex rounded-lg border border-gray-200 bg-white p-1" role="tablist" aria-label="Histórico do membro">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "updates"}
          onClick={() => setTab("updates")}
          className={cn("flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold whitespace-nowrap transition sm:gap-2 sm:px-3 sm:text-sm", tab === "updates" ? "bg-emerald-50 text-emerald-700" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800")}
        >
          <History className="size-4" />Atualizações <span className="text-xs">({memberUpdates.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "warnings"}
          onClick={() => setTab("warnings")}
          className={cn("flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold whitespace-nowrap transition sm:gap-2 sm:px-3 sm:text-sm", tab === "warnings" ? "bg-red-50 text-red-700" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800")}
        >
          <ShieldAlert className="size-4" />Advertências <span className="text-xs">({memberWarnings.length})</span>
        </button>
      </div>

      <Card>
        <CardContent>
          {tab === "updates" && (
            memberUpdates.length ? memberUpdates.map((update) => (
              <UpdateItem key={update.id} update={update} member={member} onDelete={setDeletingUpdate} />
            )) : <EmptyState icon={History} title="Nenhuma atualização" description={`${member.nome} ainda não registrou atualizações.`} />
          )}
          {tab === "warnings" && (
            memberWarnings.length ? memberWarnings.map((warning) => (
              <WarningItem
                key={warning.id}
                warning={warning}
                member={member}
                appliedBy={members.find((item) => item.id === warning.aplicadoPor)}
                onDelete={setDeletingWarning}
              />
            )) : <EmptyState icon={ShieldAlert} title="Sem advertências" description={`${member.nome} não possui advertências.`} />
          )}
        </CardContent>
      </Card>

      <Modal open={warningModalOpen} onOpenChange={setWarningModalOpen} title="Adicionar advertência" description={`Advertência para ${member.nome}.`} size="lg">
        <WarningForm
          members={members}
          actor={actor!}
          memberId={member.id}
          onCancel={() => setWarningModalOpen(false)}
          onSubmit={async (warning) => {
            const request = addWarningRequest(warning);
            try {
              const proof = await requireFaceVerification(request);
              await performVerifiedOperation(request, proof);
              setWarningModalOpen(false);
              setTab("warnings");
              toast.success("Advertência adicionada.");
            } catch (operationError) {
              if (operationError instanceof FaceVerificationCancelledError) return;
              throw operationError;
            }
          }}
        />
      </Modal>

      <ProfilePhotoEditor file={photoFile} onCancel={() => setPhotoFile(null)} onSave={savePhoto} />
      <ConfirmDialog
        open={Boolean(deletingWarning)}
        onOpenChange={(open) => !open && setDeletingWarning(null)}
        title="Remover advertência"
        description="Deseja realmente remover esta advertência? O total do membro será recalculado automaticamente."
        confirmLabel="Remover advertência"
        onConfirm={async () => {
          if (!deletingWarning) return;
          const request = deleteWarningRequest(deletingWarning.id);
          try {
            const proof = await requireFaceVerification(request);
            await performVerifiedOperation(request, proof);
            setDeletingWarning(null);
            toast.success("Advertência removida.");
          } catch (operationError) {
            if (operationError instanceof FaceVerificationCancelledError) return;
            toast.error("Não foi possível remover a advertência.", operationError instanceof Error ? operationError.message : undefined);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingUpdate)}
        onOpenChange={(open) => !open && setDeletingUpdate(null)}
        title="Remover atualização"
        description="Deseja realmente remover esta atualização? Um ponto de ATT será removido deste membro."
        confirmLabel="Remover atualização"
        onConfirm={async () => {
          if (!deletingUpdate) return;
          const request = deleteUpdateRequest(deletingUpdate.id);
          try {
            const proof = await requireFaceVerification(request);
            await performVerifiedOperation(request, proof);
            setDeletingUpdate(null);
            toast.success("Atualização removida.");
          } catch (operationError) {
            if (operationError instanceof FaceVerificationCancelledError) return;
            toast.error("Não foi possível remover a atualização.", operationError instanceof Error ? operationError.message : undefined);
          }
        }}
      />
    </div>
  );
}
