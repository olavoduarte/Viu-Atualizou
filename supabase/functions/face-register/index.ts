import {
  adminClient,
  authenticateUser,
  recentPasswordAuthentication,
  verifyCurrentPassword,
} from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import {
  DescriptorFacialService,
  parseFaceDescriptor,
  type MatchCandidate,
} from "../_shared/facialService.ts";
import {
  errorResponse,
  json,
  preflight,
  readJsonObject,
  requirePost,
} from "../_shared/http.ts";

interface EnrollmentRecord {
  member_id?: string;
  provider_person_id?: string | null;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    requirePost(request);
    const { user, claims } = await authenticateUser(request);
    const body = await readJsonObject(request);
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
        403,
        "FORBIDDEN",
        "Seu usuario nao esta associado a um membro.",
      );
    }

    let reauthenticatedAt: Date | null = null;
    if (enrollment.provider_person_id) {
      reauthenticatedAt = recentPasswordAuthentication(claims);
      if (!reauthenticatedAt) {
        reauthenticatedAt = await verifyCurrentPassword(
          user,
          body.currentPassword,
        );
      }
    }

    const facial = new DescriptorFacialService();
    const { data: duplicateData, error: duplicateError } = await database.rpc(
      "find_face_descriptor_match",
      {
        p_auth_user_id: user.id,
        p_descriptor: descriptor,
        p_include_self: false,
      },
    );
    if (duplicateError) {
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Nao foi possivel comparar sua facial.",
      );
    }

    const duplicate = duplicateData as MatchCandidate | null;
    if (duplicate?.member_id && facial.isMatch(Number(duplicate.distance))) {
      throw new AppError(
        409,
        "FACE_ALREADY_REGISTERED",
        "Esta facial ja esta vinculada a outro usuario.",
      );
    }

    const newReference = await facial.enroll(user.id, descriptor);
    const { error: commitError } = await database.rpc(
      "commit_face_registration",
      {
        p_auth_user_id: user.id,
        p_provider: newReference.provider,
        p_provider_person_id: newReference.personId,
        p_provider_persisted_face_id: newReference.persistedFaceId,
        p_provider_metadata: {
          descriptor: newReference.descriptor,
          modelVersion: facial.modelVersion,
        },
        p_reauthenticated_at: reauthenticatedAt?.toISOString() ?? null,
      },
    );
    if (commitError) {
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Nao foi possivel salvar sua facial.",
      );
    }

    return json(request, { registeredAt: new Date().toISOString() }, 201);
  } catch (error) {
    return errorResponse(request, error);
  }
});
