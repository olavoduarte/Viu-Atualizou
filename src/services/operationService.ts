import { getSupabaseClient } from "../lib/supabase";
import type {
  FaceVerificationProof,
  FaceVerificationRequest,
  SensitivePayload,
  UpdateDraft,
  WarningDraft,
} from "../types";
import { createId } from "../utils/id";

function operationId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : createId("operation");
}

function normalizeDateTime(value?: string): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    throw new Error("A data e o horário informados são inválidos.");
  }
  return date.toISOString();
}

function text(value?: string): string {
  return value?.trim() ?? "";
}

export function createUpdateRequest(draft: UpdateDraft, photoId?: string): FaceVerificationRequest {
  return {
    action: "CREATE_UPDATE",
    payload: {
      tipo: draft.tipo,
      aula: text(draft.aula),
      sala: text(draft.sala),
      local: text(draft.local),
      descricao: text(draft.descricao),
      dataHora: normalizeDateTime(draft.dataHora),
      ...(photoId ? { photoId } : {}),
    },
  };
}

export function updateUpdateRequest(
  id: string,
  draft: UpdateDraft,
): FaceVerificationRequest {
  return {
    action: "UPDATE_UPDATE",
    payload: {
      id,
      tipo: draft.tipo,
      aula: text(draft.aula),
      sala: text(draft.sala),
      local: text(draft.local),
      descricao: text(draft.descricao),
      dataHora: normalizeDateTime(draft.dataHora),
    },
  };
}

export function deleteUpdateRequest(id: string): FaceVerificationRequest {
  return { action: "DELETE_UPDATE", payload: { id } };
}

export function addWarningRequest(draft: WarningDraft): FaceVerificationRequest {
  const motivo = text(draft.motivo);
  if (!motivo) throw new Error("Informe o motivo da advertência.");

  return {
    action: "ADD_WARNING",
    payload: {
      membroId: draft.membroId,
      motivo,
      dataHora: normalizeDateTime(draft.dataHora),
    },
  };
}

export function deleteWarningRequest(id: string): FaceVerificationRequest {
  return { action: "DELETE_WARNING", payload: { id } };
}

export function updateMemberPhotoRequest(
  foto: string | null,
): FaceVerificationRequest {
  return { action: "UPDATE_MEMBER_PHOTO", payload: { foto } };
}

export function cocaPaymentRequest(
  memberId: string,
  paidAt: string,
  note: string,
  allowOutOfTurn = false,
): FaceVerificationRequest {
  return {
    action: "COCA_REGISTER_PAYMENT",
    payload: { memberId, paidAt: normalizeDateTime(paidAt), note: text(note), allowOutOfTurn },
  };
}

export function cocaPaymentDeleteRequest(id: string): FaceVerificationRequest {
  return { action: "COCA_DELETE_PAYMENT", payload: { id } };
}

export function cocaReorderRequest(orderedMemberIds: string[]): FaceVerificationRequest {
  return { action: "COCA_REORDER", payload: { orderedMemberIds } };
}

export function cocaSetCurrentRequest(
  memberId: string,
  orderedMemberIds: string[],
): FaceVerificationRequest {
  return cocaReorderRequest([memberId, ...orderedMemberIds.filter((id) => id !== memberId)]);
}

export function cocaParticipantRequest(
  action: "COCA_ADD_PARTICIPANT" | "COCA_REMOVE_PARTICIPANT",
  memberId: string,
): FaceVerificationRequest {
  return { action, payload: { memberId } };
}

export function cocaScheduleCreateRequest(scheduledFor: string | string[], note: string): FaceVerificationRequest {
  return { action: "COCA_SCHEDULE_CREATE", payload: { scheduledFor, note: text(note) } };
}

export function cocaScheduleBatchRequest(scheduledFor: string[], note: string): FaceVerificationRequest {
  return { action: "COCA_SCHEDULE_CREATE", payload: { scheduledFor, note: text(note) } };
}

export function cocaScheduleDeleteRequest(id: string): FaceVerificationRequest {
  return { action: "COCA_SCHEDULE_DELETE", payload: { id } };
}

export async function executeAdminPhotoOperation(
  memberId: string,
  foto: string | null,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("O Supabase não está configurado.");
  const { error } = await supabase.rpc("admin_update_member_photo", {
    p_target_member_id: memberId,
    p_foto: foto,
  });
  if (error) throw new Error(friendlyOperationError(error.message));
}

function friendlyOperationError(message: string): string {
  const normalized = message.toLocaleLowerCase("pt-BR");

  if (normalized.includes("proof") || normalized.includes("verification")) {
    return "A confirmação facial expirou ou já foi utilizada. Confirme sua identidade novamente.";
  }
  if (normalized.includes("not authenticated") || normalized.includes("jwt")) {
    return "Sua sessão expirou. Entre novamente para continuar.";
  }
  if (normalized.includes("payload")) {
    return "Os dados mudaram depois da confirmação facial. Revise e tente novamente.";
  }

  return "A operação não foi concluída com segurança. Nenhuma alteração foi salva.";
}

export async function executeVerifiedOperation(
  request: FaceVerificationRequest,
  proof: FaceVerificationProof,
): Promise<SensitivePayload | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error(
      "O Supabase não está configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.",
    );
  }

  if (new Date(proof.expiresAt).getTime() <= Date.now()) {
    throw new Error(
      "A confirmação facial expirou. Confirme sua identidade novamente.",
    );
  }

  const idempotencyKey = operationId();
  const parameters = {
    p_action: request.action,
    p_payload: request.payload,
    p_verification_token: proof.token,
    p_idempotency_key: idempotencyKey,
  };
  let result = await supabase.rpc("execute_verified_operation", parameters);

  // A lost response after commit must not create a duplicate ATT/warning. One
  // transport retry reuses the same idempotency key; the RPC then returns the
  // already committed result without consuming another proof.
  if (
    result.error &&
    /fetch|network|timeout|connection/i.test(result.error.message)
  ) {
    result = await supabase.rpc("execute_verified_operation", parameters);
  }

  if (result.error) {
    throw new Error(friendlyOperationError(result.error.message));
  }

  return result.data && typeof result.data === "object"
    ? (result.data as SensitivePayload)
    : null;
}
