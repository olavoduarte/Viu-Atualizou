import { getSupabaseClient } from "../lib/supabase";
import type { FaceVerificationProof, FaceVerificationRequest } from "../types";

export interface CocaRotationMember {
  memberId: string;
  name: string;
  photo: string | null;
  position: number;
  isCurrent: boolean;
}

export interface CocaPayment {
  id: string;
  memberId: string;
  memberName: string;
  memberPhoto: string | null;
  paidAt: string;
  note: string;
  recordedBy: string;
  recordedByName: string;
}

export interface CocaScheduleItem {
  id: string;
  scheduledFor: string;
  note: string;
  memberId: string | null;
  memberName: string | null;
  memberPhoto: string | null;
  past: boolean;
}

export interface CocaDashboard {
  current: { memberId: string; name: string; photo: string | null };
  next: { memberId: string; name: string; photo: string | null };
  order: CocaRotationMember[];
  payments: CocaPayment[];
  schedule: CocaScheduleItem[];
  today: string;
  currentPosition: number;
}

function client() {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("O Supabase não está configurado.");
  return supabase;
}

export async function getCocaDashboard(): Promise<CocaDashboard> {
  const { data, error } = await client().rpc("get_coca_dashboard");
  if (error) throw new Error("Não foi possível carregar a Coca da Vez.");
  return data as CocaDashboard;
}

export async function executeCocaOperation(
  request: FaceVerificationRequest,
  proof: FaceVerificationProof,
): Promise<void> {
  const idempotencyKey = crypto.randomUUID();
  const supabase = client();
  const parameters = {
    p_action: request.action,
    p_payload: request.payload,
    p_verification_token: proof.token,
    p_idempotency_key: idempotencyKey,
  };
  let result = await supabase.rpc("execute_coca_verified_operation", parameters);
  if (result.error && /fetch|network|timeout|connection/i.test(result.error.message)) {
    result = await supabase.rpc("execute_coca_verified_operation", parameters);
  }
  const { error } = result;
  if (error) {
    const message = error.message.toLocaleLowerCase("pt-BR");
    if (message.includes("out_of_turn")) {
      throw new Error("Esse participante não é o responsável atual pela Coca.");
    }
    if (message.includes("proof") || message.includes("verification")) {
      throw new Error("A confirmação facial expirou ou já foi utilizada.");
    }
    if (message.includes("duplicate") || message.includes("already_exists")) {
      throw new Error("Essa alteração já foi registrada.");
    }
    if (message.includes("reorder_must_include_all_members_once")) {
      throw new Error("A lista de participantes mudou. Atualize a tela e tente salvar novamente.");
    }
    if (message.includes("not_authenticated") || message.includes("jwt")) {
      throw new Error("Sua sessão expirou. Entre novamente para salvar a ordem.");
    }
    throw new Error(`A alteração da Coca não foi salva: ${error.message}`);
  }
}
