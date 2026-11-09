import { Filter, History, Plus, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { UpdateItem, UpdatePhotoViewer } from "../components/features";
import { Field, Select, TextInput } from "../components/forms/FormControls";
import { UpdateForm } from "../components/forms/UpdateForm";
import { PageHeader } from "../components/layout";
import { Button, Card, CardContent, ConfirmDialog, EmptyState, Modal, useToast } from "../components/ui";
import { FaceVerificationCancelledError, useFaceVerification } from "../facial";
import { useAppStore } from "../hooks/useAppStore";
import { deleteUpdateRequest, updateUpdateRequest } from "../services/operationService";
import { runUpdatePhotoCleanup } from "../services/updatePhotoCleanupService";
import { UPDATE_TYPES, type Update, type UpdateFilters } from "../types";
import { filterUpdates } from "../utils";

const EMPTY_FILTERS: UpdateFilters = {};

export function HistoryPage() {
  const { members, updates, photosByUpdate, photoError, performVerifiedOperation } = useAppStore();
  const { member } = useAuth();
  const { requireFaceVerification } = useFaceVerification();
  const navigate = useNavigate();
  const toast = useToast();
  const [filters, setFilters] = useState<UpdateFilters>(EMPTY_FILTERS);
  const [editing, setEditing] = useState<Update | null>(null);
  const [deleting, setDeleting] = useState<Update | null>(null);
  const [viewingPhotoUpdateId, setViewingPhotoUpdateId] = useState<string | null>(null);
  const viewingUpdate = updates.find((update) => update.id === viewingPhotoUpdateId) ?? null;

  const filteredUpdates = useMemo(
    () => filterUpdates(updates, filters, members),
    [filters, members, updates],
  );
  const hasFilters = Object.values(filters).some(Boolean);

  const setFilter = <K extends keyof UpdateFilters>(key: K, value: UpdateFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value || undefined }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Histórico"
        description={`${filteredUpdates.length} ${filteredUpdates.length === 1 ? "atualização encontrada" : "atualizações encontradas"}.`}
        actions={
          <Button leadingIcon={<Plus className="size-4" />} onClick={() => navigate("/atualizar")} className="hidden sm:inline-flex">
            Nova atualização
          </Button>
        }
      />

      {photoError && <p role="alert" className="text-sm text-red-600">{photoError}</p>}

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-950">
            <SlidersHorizontal className="size-4 text-emerald-600" aria-hidden="true" />
            Filtros
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Buscar" htmlFor="history-search" className="sm:col-span-2 lg:col-span-1">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <TextInput id="history-search" value={filters.busca ?? ""} onChange={(event) => setFilter("busca", event.target.value)} placeholder="Sala, aula, descrição..." className="pl-10" />
              </div>
            </Field>
            <Field label="Membro" htmlFor="history-member">
              <Select id="history-member" value={filters.membroId ?? ""} onChange={(event) => setFilter("membroId", event.target.value)}>
                <option value="">Todos</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.nome}</option>)}
              </Select>
            </Field>
            <Field label="Data" htmlFor="history-date">
              <TextInput id="history-date" type="date" value={filters.data ?? ""} onChange={(event) => setFilter("data", event.target.value)} />
            </Field>
            <Field label="Tipo" htmlFor="history-type">
              <Select id="history-type" value={filters.tipo ?? ""} onChange={(event) => setFilter("tipo", event.target.value as UpdateFilters["tipo"])}>
                <option value="">Todos</option>
                {UPDATE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>
            </Field>
            <Field label="Aula ou professor" htmlFor="history-class">
              <TextInput id="history-class" value={filters.aula ?? ""} onChange={(event) => setFilter("aula", event.target.value)} placeholder="Ex.: Eliandro" />
            </Field>
          </div>
          {hasFilters && (
            <div className="flex items-center justify-between border-t border-gray-100 pt-4">
              <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500"><Filter className="size-3.5" />Filtros ativos</span>
              <Button size="sm" variant="ghost" leadingIcon={<RotateCcw className="size-3.5" />} onClick={() => setFilters(EMPTY_FILTERS)}>Limpar</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          {filteredUpdates.length ? (
            filteredUpdates.map((update) => (
              <UpdateItem
                key={update.id}
                update={update}
                member={members.find((member) => member.id === update.membroId)}
                photo={photosByUpdate[update.id]}
                onViewPhoto={(selected) => setViewingPhotoUpdateId(selected.id)}
                onEdit={setEditing}
                onDelete={setDeleting}
              />
            ))
          ) : (
            <EmptyState
              icon={History}
              title={hasFilters ? "Nada encontrado" : "Histórico vazio"}
              description={hasFilters ? "Nenhum registro corresponde aos filtros atuais." : "Nenhuma atualização registrada."}
              action={hasFilters ? <Button variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>Limpar filtros</Button> : undefined}
            />
          )}
        </CardContent>
      </Card>

      {viewingUpdate && <UpdatePhotoViewer photo={photosByUpdate[viewingUpdate.id] ?? null} update={viewingUpdate} member={members.find((person) => person.id === viewingUpdate.membroId)} onClose={() => setViewingPhotoUpdateId(null)} />}

      <Modal open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)} title="Editar atualização" description="A edição não adiciona um novo ponto de ATT." size="lg">
        {editing && (
          <UpdateForm
            member={member!}
            update={editing}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              const request = updateUpdateRequest(editing.id, values);
              try {
                const proof = await requireFaceVerification(request);
                await performVerifiedOperation(request, proof);
                setEditing(null);
                toast.success("Atualização editada com sucesso.");
              } catch (operationError) {
                if (operationError instanceof FaceVerificationCancelledError) return;
                throw operationError;
              }
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remover atualização"
        description="Deseja realmente remover esta atualização? O ponto de ATT do responsável também será removido."
        confirmLabel="Remover atualização"
        onConfirm={async () => {
          if (!deleting) return;
          const request = deleteUpdateRequest(deleting.id);
          try {
            const proof = await requireFaceVerification(request);
            await performVerifiedOperation(request, proof);
            setDeleting(null);
            try {
              const cleanup = await runUpdatePhotoCleanup();
              if (cleanup.failed > 0) toast.warning("Atualização removida. A limpeza da foto será repetida automaticamente.");
              else toast.success("Atualização removida.");
            } catch {
              toast.warning("Atualização removida. A limpeza da foto será repetida automaticamente.");
            }
          } catch (operationError) {
            if (operationError instanceof FaceVerificationCancelledError) return;
            toast.error(
              "Não foi possível remover a atualização.",
              operationError instanceof Error ? operationError.message : undefined,
            );
          }
        }}
      />
    </div>
  );
}
