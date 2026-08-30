import { adminClient, authenticateUser } from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import {
  DescriptorFacialService,
  parseFaceDescriptor,
  type FaceDescriptor,
  type MatchCandidate,
} from "../_shared/facialService.ts";
import {
  errorResponse,
  json,
  preflight,
  readJsonObject,
  requirePost,
} from "../_shared/http.ts";
import {
  createOpaqueToken,
  proofTtlSeconds,
  sha256Hex,
} from "../_shared/proof.ts";

interface EnrollmentRecord {
  member_id?: string;
  provider?: string | null;
  provider_metadata?: { descriptor?: unknown } | null;
}

function parseAction(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Z][A-Z0-9_]{1,63}$/.test(value)) {
    throw new AppError(400, "BAD_REQUEST", "A acao protegida e invalida.");
  }
  return value;
}

function parsePayload(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Os dados da operacao sao invalidos.",
      );
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Os dados da operacao sao invalidos.",
    );
  }
  return value as Record<string, unknown>;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    requirePost(request);
    const { user } = await authenticateUser(request);
    const body = await readJsonObject(request);
    const action = parseAction(body.action);
    const payload = parsePayload(body.payload);
    const descriptor = parseFaceDescriptor(body.descriptor);
    const database = adminClient();

    const { data: enrollmentData, error: enrollmentError } = await database.rpc(
      "get_face_enrollment_for_auth_user",
      { p_auth_user_id: user.id },
    );
    if (enrollmentError) {
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Nao foi possivel consultar sua facial.",
      );
    }

    const enrollment =
      (Array.isArray(enrollmentData) ? enrollmentData[0] : enrollmentData) as
        | EnrollmentRecord
        | null;
    if (!enrollment?.member_id) {
      throw new AppError(
        409,
        "FACE_NOT_REGISTERED",
        "Cadastre sua facial para continuar.",
      );
    }
    if (enrollment.provider !== "face-api-descriptor") {
      throw new AppError(
        500,
        "NOT_CONFIGURED",
        "O provedor da facial cadastrada nao e suportado.",
      );
    }

    const registeredDescriptor = parseFaceDescriptor(
      enrollment.provider_metadata?.descriptor,
    ) as FaceDescriptor;
    const facial = new DescriptorFacialService();
    const verification = facial.verify(descriptor, registeredDescriptor);
    if (!verification.matched) {
      throw new AppError(
        403,
        "FACE_MISMATCH",
        "A facial nao corresponde ao usuario conectado.",
      );
    }

    const { data: matchData, error: matchError } = await database.rpc(
      "find_face_descriptor_match",
      {
        p_auth_user_id: user.id,
        p_descriptor: descriptor,
        p_include_self: true,
      },
    );
    if (matchError) {
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Nao foi possivel confirmar sua facial.",
      );
    }
    const closestMatch = matchData as MatchCandidate | null;
    if (closestMatch?.member_id !== enrollment.member_id) {
      throw new AppError(
        403,
        "FACE_MISMATCH",
        "A facial nao corresponde ao usuario conectado.",
      );
    }

    const proofToken = createOpaqueToken();
    const tokenHash = await sha256Hex(proofToken);
    const expiresAt = new Date(Date.now() + proofTtlSeconds() * 1000);
    const { error: proofError } = await database.rpc(
      "issue_face_verification_proof",
      {
        p_auth_user_id: user.id,
        p_action: action,
        p_payload: payload,
        p_token_hash: tokenHash,
        p_provider: facial.provider,
        p_confidence: verification.confidence,
        p_expires_at: expiresAt.toISOString(),
      },
    );
    if (proofError) {
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Nao foi possivel autorizar a operacao.",
      );
    }

    return json(request, {
      token: proofToken,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    return errorResponse(request, error);
  }
});
