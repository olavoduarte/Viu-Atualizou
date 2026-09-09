import { getSupabaseClient } from "../lib/supabase";
import type {
  FaceVerificationProof,
  FaceVerificationRequest,
} from "../types";
import type { FaceDescriptor } from "./faceDescriptorService";

export type FacialErrorCode =
  | "NOT_CONFIGURED"
  | "NOT_AUTHENTICATED"
  | "FACE_NOT_REGISTERED"
  | "REAUTH_REQUIRED"
  | "NO_FACE"
  | "MULTIPLE_FACES"
  | "FACE_MISMATCH"
  | "FACE_NOT_RECOGNIZED"
  | "FACE_ALREADY_REGISTERED"
  | "CAMERA_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "INVALID_IMAGE"
  | "UNKNOWN";

export class FacialServiceError extends Error {
  constructor(
    public readonly code: FacialErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "FacialServiceError";
  }
}

interface FunctionErrorPayload {
  code?: FacialErrorCode;
  message?: string;
  error?: string;
}

function configuredClient() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new FacialServiceError(
      "NOT_CONFIGURED",
      "O serviço de autenticação ainda não foi configurado.",
    );
  }
  return supabase;
}

async function functionError(
  error: unknown,
  fallback = "O serviço facial não respondeu. Tente novamente.",
): Promise<FacialServiceError> {
  let payload: FunctionErrorPayload | null = null;

  if (error && typeof error === "object" && "context" in error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        payload = (await context.clone().json()) as FunctionErrorPayload;
      } catch {
        payload = null;
      }
    }
  }

  const rawMessage =
    payload?.message ??
    payload?.error ??
    (error instanceof Error ? error.message : fallback);
  const normalized = rawMessage.toLocaleLowerCase("pt-BR");
  let code: FacialErrorCode = payload?.code ?? "UNKNOWN";

  if (code === "UNKNOWN") {
    if (normalized.includes("timeout")) code = "TIMEOUT";
    else if (normalized.includes("jwt") || normalized.includes("session")) {
      code = "NOT_AUTHENTICATED";
    } else if (normalized.includes("fetch") || normalized.includes("network")) {
      code = "PROVIDER_UNAVAILABLE";
    }
  }

  return new FacialServiceError(code, friendlyFacialMessage(code, rawMessage));
}

export function friendlyFacialMessage(
  code: FacialErrorCode,
  fallback?: string,
): string {
  const messages: Partial<Record<FacialErrorCode, string>> = {
    NOT_CONFIGURED: "O serviço facial ainda não foi configurado.",
    NOT_AUTHENTICATED: "Sua sessão expirou. Entre novamente para continuar.",
    FACE_NOT_REGISTERED: "Você precisa cadastrar sua facial antes desta operação.",
    REAUTH_REQUIRED: "Confirme sua senha novamente antes de recadastrar a facial.",
    NO_FACE: "Não conseguimos encontrar um rosto. Posicione-se melhor e tente novamente.",
    MULTIPLE_FACES:
      "Detectamos mais de uma pessoa na câmera. Certifique-se de que apenas você esteja visível.",
    FACE_MISMATCH:
      "A facial identificada não corresponde ao usuário conectado.",
    FACE_ALREADY_REGISTERED:
      "Esta facial já está vinculada a outro usuário. Entre com a conta correta ou procure o administrador.",
    PROVIDER_UNAVAILABLE:
      "O serviço facial está indisponível. Nenhuma alteração foi realizada.",
    TIMEOUT: "A validação demorou demais. Tente novamente.",
    INVALID_IMAGE: "A captura não pôde ser analisada. Ajuste a posição e tente novamente.",
  };

  return messages[code] ?? fallback ?? "Não foi possível confirmar sua identidade.";
}

export async function registerFace(
  descriptor: FaceDescriptor,
): Promise<{ registeredAt: string }> {
  const supabase = configuredClient();

  const { data, error } = await supabase.functions.invoke("face-register", {
    body: { descriptor },
  });

  if (error) throw await functionError(error);
  if (!data || typeof data.registeredAt !== "string") {
    throw new FacialServiceError(
      "UNKNOWN",
      "O cadastro não retornou uma confirmação válida.",
    );
  }

  return { registeredAt: data.registeredAt };
}

export async function verifyFace(
  descriptor: FaceDescriptor,
  request: FaceVerificationRequest,
): Promise<FaceVerificationProof> {
  const supabase = configuredClient();

  const { data, error } = await supabase.functions.invoke("face-verify", {
    body: {
      descriptor,
      action: request.action,
      payload: request.payload,
    },
  });

  if (error) throw await functionError(error);
  if (
    !data ||
    typeof data.token !== "string" ||
    typeof data.expiresAt !== "string"
  ) {
    throw new FacialServiceError(
      "UNKNOWN",
      "A confirmação facial não retornou uma prova válida.",
    );
  }

  return { token: data.token, expiresAt: data.expiresAt };
}

export async function faceLogin(descriptor: FaceDescriptor): Promise<void> {
  const supabase = configuredClient();
  const { data, error } = await supabase.functions.invoke("face-login", { body: { descriptor } });
  if (error) throw await functionError(error);
  if (!data || typeof data.tokenHash !== "string") {
    throw new FacialServiceError("UNKNOWN", "A autenticação facial não retornou uma sessão válida.");
  }
  const { error: otpError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: data.tokenHash });
  if (otpError) throw await functionError(otpError, "Não foi possível criar sua sessão facial.");
}
