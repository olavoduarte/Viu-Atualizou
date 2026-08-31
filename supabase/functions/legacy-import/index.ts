import { adminClient, authenticatePrivileged } from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import {
  errorResponse,
  json,
  preflight,
  readJsonObject,
  requirePost,
} from "../_shared/http.ts";

function requiredString(value: unknown, field: string, max: number): string {
  if (
    typeof value !== "string" || value.trim().length === 0 || value.length > max
  ) {
    throw new AppError(400, "BAD_REQUEST", `${field} é inválido.`);
  }
  return value.trim();
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    requirePost(request);
    const actor = await authenticatePrivileged(request);
    const body = await readJsonObject(request);
    const source = requiredString(body.source, "source", 64);
    const idempotencyKey = requiredString(
      body.idempotencyKey,
      "idempotencyKey",
      128,
    );
    if (
      !body.payload || typeof body.payload !== "object" ||
      Array.isArray(body.payload)
    ) {
      throw new AppError(400, "BAD_REQUEST", "payload é inválido.");
    }

    const { data, error } = await adminClient().rpc("import_legacy_state", {
      p_source: source,
      p_idempotency_key: idempotencyKey,
      p_payload: body.payload,
      p_requested_by: actor.user?.id ?? null,
    });
    if (error) {
      if (error.code === "23505") {
        throw new AppError(
          409,
          "IMPORT_CONFLICT",
          "Esta chave já foi usada com dados diferentes.",
        );
      }
      throw new AppError(
        500,
        "DATABASE_ERROR",
        "Não foi possível importar os dados.",
      );
    }

    return json(request, {
      imported: true,
      idempotencyKey,
      result: data,
    });
  } catch (error) {
    return errorResponse(request, error);
  }
});
