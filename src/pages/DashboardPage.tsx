import {
  ArrowRight,
  CalendarDays,
  Copy,
  Crown,
  History,
  MapPinned,
  Plus,
  School,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { CurrentStatusCard, LegacyMigrationCard, QuickActions, RankingCard, UpdateItem, UpdatePhotoViewer, type QuickAction } from "../components/features";
import { InteractiveSelector, type SelectorOption } from "../components/features/InteractiveSelector";
import { UpdateForm } from "../components/forms/UpdateForm";
import { PageHeader } from "../components/layout";
import { Badge, Button, Card, CardContent, EmptyState, Modal, useToast } from "../components/ui";
import { FaceVerificationCancelledError, useFaceVerification } from "../facial";
import { useAppStore } from "../hooks/useAppStore";
import { useNow } from "../hooks/useNow";
import { publishUpdate } from "../services/publishUpdateService";
import type { Update, UpdateDraft } from "../types";
import { copyToClipboard, formatDateTime, formatRankingForClipboard, formatStatusForClipboard, sortUpdatesNewest, toLocalDateKey } from "../utils";

export function DashboardPage() {
  const {
    members,
    updates,
    photosByUpdate,
    photoError,
    currentSnapshot,
    roomHistory,
    ranking,
    monthlyStats,
    performVerifiedOperation,
  } = useAppStore();
  const { member } = useAuth();
  const { requireFaceVerification } = useFaceVerification();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [preset, setPreset] = useState<Partial<UpdateDraft>>({});
  const [modalTitle, setModalTitle] = useState("Nova atualização");
  const [compactForm, setCompactForm] = useState(false);
  const [viewingPhotoUpdateId, setViewingPhotoUpdateId] = useState<string | null>(null);
  const now = useNow(60_000);
  const todayKey = toLocalDateKey(now);
  const todayRoomHistory = roomHistory.filter((entry) => toLocalDateKey(entry.dataHora) === todayKey);
  const todayRoom = todayRoomHistory[0] ?? null;

  const currentMember = members.find((member) => member.id === currentSnapshot.update?.membroId);
  const recentUpdates = sortUpdatesNewest(updates).slice(0, 3);
  const photoUpdates = sortUpdatesNewest(updates).filter((update) => Boolean(photosByUpdate[update.id])).slice(0, 5);
  const galleryOptions: SelectorOption[] = photoUpdates.map((update) => ({
    id: update.id,
    title: update.descricao || update.tipo,
    description: members.find((person) => person.id === update.membroId)?.nome ?? "Membro do grupo",
    meta: `${formatDateTime(update.dataHora)}${update.local ? ` · ${update.local}` : ""}`,
    image: photosByUpdate[update.id].thumbnailUrl,
    type: update.tipo,
  }));
  const viewingUpdate: Update | null = updates.find((update) => update.id === viewingPhotoUpdateId) ?? null;

  const openUpdate = (draft: Partial<UpdateDraft> = {}, title = "Nova atualização", compact = false) => {
    // Começa cada atalho com campos opcionais vazios para não reutilizar a sala anterior.
    setPreset({ aula: "", sala: "", local: "", descricao: "", ...draft });
    setModalTitle(title);
    setCompactForm(compact);
    setModalOpen(true);
  };

  const handleQuickAction = (action: QuickAction) => {
    openUpdate(action.draft, action.label, true);
  };

  const handleCopyStatus = async () => {
    const copied = await copyToClipboard(formatStatusForClipboard(currentSnapshot, currentMember));
    if (copied) toast.success("Status copiado", "Pronto para enviar no WhatsApp.");
    else toast.error("Não foi possível copiar", "Seu navegador bloqueou o acesso à área de transferência.");
  };

  const handleCopyRanking = async () => {
    const copied = await copyToClipboard(formatRankingForClipboard(ranking));
    if (copied) toast.success("Placar copiado", "Pronto para enviar no grupo.");
    else toast.error("Não foi possível copiar", "Seu navegador bloqueou o acesso à área de transferência.");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Painel do grupo"
        description="100% atualizado igual Bomba Patch."
        actions={
          <Button leadingIcon={<Plus className="size-4" />} onClick={() => openUpdate()} className="hidden sm:inline-flex">
            Nova atualização
          </Button>
        }
      />

      {member && !member.facialRegistered && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-gray-950">Configure sua facial</h2>
              <p className="mt-1 text-sm leading-6 text-gray-600">
                Você pode consultar o sistema, mas precisa cadastrar sua facial antes de alterar informações.
              </p>
            </div>
            <Link
              to="/minha-facial"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Cadastrar facial
            </Link>
          </CardContent>
        </Card>
      )}

      <LegacyMigrationCard />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.75fr)]">
        <div className="min-w-0 space-y-5">
          <CurrentStatusCard
            snapshot={currentSnapshot}
            member={currentMember}
            photo={currentSnapshot.update ? photosByUpdate[currentSnapshot.update.id] : undefined}
            onViewPhoto={() => setViewingPhotoUpdateId(currentSnapshot.update?.id ?? null)}
            onNewUpdate={() => openUpdate()}
            onCopy={handleCopyStatus}
          />
          {galleryOptions.length > 0 && <section aria-labelledby="moments-title" className="min-w-0">
            <h2 id="moments-title" className="mb-3 text-lg font-bold text-gray-950">Momentos do grupo</h2>
            <InteractiveSelector options={galleryOptions} onOpen={setViewingPhotoUpdateId} />
          </section>}
          {photoError && <p role="alert" className="text-sm text-red-600">{photoError}</p>}
        </div>

        <Card className="overflow-hidden shadow-soft">
          <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <School className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase text-gray-400">Sala atual</p>
                  <p className="text-sm font-semibold text-gray-800">Onde encontrar o grupo</p>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => openUpdate({ tipo: "Sala" }, "Mudar sala", true)}>
                Alterar
              </Button>
            </div>
          </div>
          <CardContent>
            <p className="break-words text-3xl font-extrabold uppercase text-gray-950">
              {todayRoom?.sala || "Sem sala atual"}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {todayRoom ? `Informada hoje em ${formatDateTime(todayRoom.dataHora)}` : "Sem atualização recente de sala hoje."}
            </p>

            <div className="mt-6 border-t border-gray-100 pt-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-gray-400">Salas recentes</p>
                <History className="size-4 text-gray-400" aria-hidden="true" />
              </div>
              {todayRoomHistory.length ? (
                <div className="space-y-3">
                  {todayRoomHistory.slice(0, 3).map((entry, index) => (
                    <div key={entry.updateId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-gray-800">
                        <MapPinned className="size-4 shrink-0 text-gray-400" />
                        <span className="truncate">{entry.sala}</span>
                      </span>
                      {index === 0 ? <Badge tone="info">Atual</Badge> : <span className="shrink-0 text-xs text-gray-400">{formatDateTime(entry.dataHora)}</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">Sem sala recente e sem atualização de sala hoje.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="quick-actions-title">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="quick-actions-title" className="text-lg font-bold text-gray-950">Status rápido</h2>
            <p className="mt-0.5 text-sm text-gray-500">Situações comuns do grupo.</p>
          </div>
        </div>
        <QuickActions onSelect={handleQuickAction} />
      </section>

      <section aria-labelledby="month-title" className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div className="grid divide-y divide-gray-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400"><CalendarDays className="size-4" />{monthlyStats.label}</div>
            <p className="mt-2 text-2xl font-bold text-gray-950">{monthlyStats.totalAtualizacoes}</p>
            <p className="text-sm text-gray-500">Atualizações no mês</p>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400"><Sparkles className="size-4" />Mais atualizou</div>
            <p className="mt-2 truncate text-base font-bold text-gray-950">{monthlyStats.membroQueMaisAtualizou?.member.nome ?? "Ninguém ainda"}</p>
            <p className="text-sm text-gray-500">
              {monthlyStats.membroQueMaisAtualizou?.totalAtualizacoes ?? 0} {monthlyStats.membroQueMaisAtualizou?.totalAtualizacoes === 1 ? "atualização" : "atualizações"} neste mês
            </p>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-red-700"><ShieldAlert className="size-4" />Advertências</div>
            <p className="mt-2 text-2xl font-bold text-red-700">{monthlyStats.totalAdvertencias}</p>
            <p className="truncate text-sm text-gray-500">
              {monthlyStats.membroComMaisAdvertencias
                ? `${monthlyStats.membroComMaisAdvertencias.member.nome} tem mais no mês`
                : "nenhuma registrada no mês"}
            </p>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400"><Crown className="size-4" />Líder geral</div>
            <p className="mt-2 truncate text-base font-bold text-gray-950">{ranking[0]?.totalAtualizacoes ? ranking[0].nome : "Ninguém ainda"}</p>
            <p className="text-sm text-gray-500">
              {ranking[0]?.totalAtualizacoes ?? 0} {ranking[0]?.totalAtualizacoes === 1 ? "atualização" : "atualizações"} no total
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="score-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="score-title" className="text-lg font-bold text-gray-950">Placar do grupo</h2>
            <p className="mt-0.5 text-sm text-gray-500">Mais atualizações primeiro. Menos advertências desempata.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" leadingIcon={<Copy className="size-4" />} onClick={handleCopyRanking}>Copiar</Button>
            <Link to="/ranking" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
              Ver placar <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ranking.map((member) => <RankingCard key={member.id} member={member} compact />)}
        </div>
      </section>

      <section aria-labelledby="recent-title">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="recent-title" className="text-lg font-bold text-gray-950">Atividade recente</h2>
            <p className="mt-0.5 text-sm text-gray-500">As últimas notícias do grupo.</p>
          </div>
          <Link to="/historico" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
            Histórico <ArrowRight className="size-4" />
          </Link>
        </div>
        <Card>
          <CardContent>
            {recentUpdates.length ? recentUpdates.map((update) => (
              <UpdateItem key={update.id} update={update} member={members.find((member) => member.id === update.membroId)} photo={photosByUpdate[update.id]} onViewPhoto={(selected) => setViewingPhotoUpdateId(selected.id)} />
            )) : (
              <EmptyState icon={History} title="Nenhuma atualização ainda" description="O grupo ainda não tem atividade registrada." action={<Button leadingIcon={<Plus className="size-4" />} onClick={() => openUpdate()}>Criar atualização</Button>} />
            )}
          </CardContent>
        </Card>
      </section>

      {viewingUpdate && <UpdatePhotoViewer photo={photosByUpdate[viewingUpdate.id] ?? null} update={viewingUpdate} member={members.find((person) => person.id === viewingUpdate.membroId)} onClose={() => setViewingPhotoUpdateId(null)} />}

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={modalTitle}
        description={compactForm ? "Status rápido do grupo." : "O que está acontecendo agora?"}
        size="lg"
      >
        {member && (
          <UpdateForm
            key={`${modalTitle}-${modalOpen}`}
            member={member}
            initialValues={preset}
            compact={compactForm}
            onCancel={() => setModalOpen(false)}
            onSubmit={async (values) => {
              try {
                await publishUpdate(values, requireFaceVerification, performVerifiedOperation);
                setModalOpen(false);
                toast.success("Atualização publicada com sucesso.");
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
