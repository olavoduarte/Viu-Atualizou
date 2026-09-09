export type ErrorCode =
  | "BAD_REQUEST"
  | "NOT_AUTHENTICATED"
  | "FORBIDDEN"
  | "METHOD_NOT_ALLOWED"
  | "INVALID_IMAGE"
  | "NO_FACE"
  | "MULTIPLE_FACES"
  | "FACE_NOT_REGISTERED"
  | "FACE_MISMATCH"
  | "FACE_NOT_RECOGNIZED"
  | "AUTH_ERROR"
  | "FACE_ALREADY_REGISTERED"
  | "REAUTH_REQUIRED"
  | "PROVIDER_UNAVAILABLE"
  | "NOT_CONFIGURED"
  | "TIMEOUT"
  | "DATABASE_ERROR"
  | "IMPORT_CONFLICT"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function asAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  return new AppError(
    500,
    "INTERNAL_ERROR",
    "Não foi possível concluir a operação.",
  );
}
