import { BookOpen, Clock3, MapPin, Radio, School } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { UpdateForm } from "../components/forms/UpdateForm";
import { PageHeader } from "../components/layout";
import { Avatar, Badge, Card, CardContent, CardHeader, CardTitle, useToast } from "../components/ui";
import { FaceVerificationCancelledError, useFaceVerification } from "../facial";
import { useAppStore } from "../hooks/useAppStore";
import { createUpdateRequest } from "../services/operationService";
import { formatRelativeTime } from "../utils";

export function NewUpdatePage() {
  const { members, currentSnapshot, performVerifiedOperation } = useAppStore();
  const { member } = useAuth();
  const { requireFaceVerification } = useFaceVerification();
  const navigate = useNavigate();
  const toast = useToast();
  const currentMember = members.find((member) => member.id === currentSnapshot.update?.membroId);

  return (
    <div className="space-y-6">
      <PageHeader title="Nova atualização" description="O que está acontecendo agora?" />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radio className="size-5 text-emerald-600" aria-hidden="true" />
              Detalhes da atualização
            </CardTitle>
          </CardHeader>
          <CardContent>
            {member && (
              <UpdateForm
                member={member}
                onCancel={() => navigate(-1)}
                onSubmit={async (values) => {
                  const request = createUpdateRequest(values);
                  try {
                    const proof = await requireFaceVerification(request);
                    await performVerifiedOperation(request, proof);
                    toast.success("Atualização publicada com sucesso.");
                    navigate("/");
                  } catch (operationError) {
                    if (operationError instanceof FaceVerificationCancelledError) return;
                    throw operationError;
                  }
                }}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Agora no grupo</CardTitle>
              <Badge tone={currentSnapshot.update ? "success" : "neutral"}>{currentSnapshot.update ? "Atual" : "Vazio"}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {currentSnapshot.update ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar name={currentMember?.nome ?? "Membro"} src={currentMember?.foto} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-gray-950">{currentMember?.nome}</p>
                    <p className="text-xs text-gray-500">{formatRelativeTime(currentSnapshot.update.dataHora)}</p>
                  </div>
                </div>
                <div className="space-y-3 border-t border-gray-100 pt-4 text-sm">
                  <p className="flex items-center gap-2 text-gray-700"><BookOpen className="size-4 text-gray-400" />{currentSnapshot.aula || "Aula não informada"}</p>
                  <p className="flex items-center gap-2 font-semibold text-gray-900"><School className="size-4 text-emerald-600" />{currentSnapshot.sala || "Sala não informada"}</p>
                  <p className="flex items-center gap-2 text-gray-700"><MapPin className="size-4 text-gray-400" />{currentSnapshot.local || "Local não informado"}</p>
                  <p className="flex items-center gap-2 text-xs text-gray-500"><Clock3 className="size-4" />{currentSnapshot.update.tipo}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm leading-6 text-gray-500">Nenhum status anterior.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
