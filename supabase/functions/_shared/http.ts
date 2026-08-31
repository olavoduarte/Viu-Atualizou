import { AppError, asAppError } from "./errors.ts";

const DEFAULT_ALLOWED_HEADERS =
  "authorization, x-client-info, apikey, content-type";

function allowedOrigins(): string[] {
  return (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function corsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin") ?? "";
  const configured = allowedOrigins();
  const allowOrigin = configured.length === 0
    ? "*"
    : configured.includes(origin)
    ? origin
    : configured[0];

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": DEFAULT_ALLOWED_HEADERS,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export function preflight(request: Request): Response | null {
  if (request.method !== "OPTIONS") return null;
  return new Response("ok", { headers: corsHeaders(request) });
}

export function json(
  request: Request,
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function errorResponse(request: Request, error: unknown): Response {
  const safeError = asAppError(error);
  return json(request, {
    code: safeError.code,
    message: safeError.message,
  }, safeError.status);
}

export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]
    .trim();
  // A 6 MiB binary capture expands to roughly 8 MiB in base64. Reject clearly
  // oversized bodies before parsing them into memory.
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 9 * 1024 * 1024) {
    throw new AppError(413, "INVALID_IMAGE", "A requisição é muito grande.");
  }

  if (contentType === "multipart/form-data") {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "O formulário enviado é inválido.",
      );
    }
    const result: Record<string, unknown> = {};
    for (const [key, value] of form.entries()) result[key] = value;
    return result;
  }

  if (contentType !== "application/json") {
    throw new AppError(
      415,
      "BAD_REQUEST",
      "Envie os dados como JSON ou formulário multipart.",
    );
  }

  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new AppError(400, "BAD_REQUEST", "O JSON enviado é inválido.");
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError(400, "BAD_REQUEST", "O corpo da requisição é inválido.");
  }
  return value as Record<string, unknown>;
}

export function requirePost(request: Request): void {
  if (request.method !== "POST") {
    throw new AppError(405, "METHOD_NOT_ALLOWED", "Método não permitido.");
  }
}
