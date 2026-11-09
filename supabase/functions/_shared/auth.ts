import {
  createClient,
  type SupabaseClient,
  type User,
} from "npm:@supabase/supabase-js@2";
import { AppError } from "./errors.ts";

interface AuthenticatedUser {
  user: User;
  accessToken: string;
  claims: Record<string, unknown>;
}

interface PrivilegedActor {
  user: User | null;
  isServiceRole: boolean;
}

function requiredSecret(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new AppError(
      500,
      "NOT_CONFIGURED",
      "O serviço não está configurado.",
    );
  }
  return value;
}

export function adminClient(): SupabaseClient {
  return createClient(
    requiredSecret("SUPABASE_URL"),
    requiredSecret("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

function bearerToken(request: Request): string {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match?.[1]) {
    throw new AppError(401, "NOT_AUTHENTICATED", "Faça login para continuar.");
  }
  return match[1].trim();
}

function decodeClaims(token: string): Record<string, unknown> {
  try {
    const segment = token.split(".")[1];
    if (!segment) return {};
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function equalSecret(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const a = new Uint8Array(leftHash);
  const b = new Uint8Array(rightHash);
  let different = a.length ^ b.length;
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    different |= a[index] ^ b[index];
  }
  return different === 0;
}

/** For a server-to-server function that disables gateway JWT verification. */
export async function isServiceRoleRequest(request: Request): Promise<boolean> {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  return Boolean(match?.[1] && await equalSecret(match[1].trim(), requiredSecret("SUPABASE_SERVICE_ROLE_KEY")));
}

export async function authenticateUser(
  request: Request,
): Promise<AuthenticatedUser> {
  const accessToken = bearerToken(request);
  const { data, error } = await adminClient().auth.getUser(accessToken);
  if (error || !data.user) {
    throw new AppError(
      401,
      "NOT_AUTHENTICATED",
      "Sua sessão expirou. Entre novamente.",
    );
  }
  return { user: data.user, accessToken, claims: decodeClaims(accessToken) };
}

export async function authenticatePrivileged(
  request: Request,
): Promise<PrivilegedActor> {
  const token = bearerToken(request);
  const serviceRoleKey = requiredSecret("SUPABASE_SERVICE_ROLE_KEY");
  if (await equalSecret(token, serviceRoleKey)) {
    return { user: null, isServiceRole: true };
  }

  const authenticated = await authenticateUser(request);
  const metadata = authenticated.user.app_metadata ?? {};
  const roles = Array.isArray(metadata.roles) ? metadata.roles : [];
  const isAdmin = metadata.role === "admin" || metadata.is_admin === true ||
    roles.includes("admin");
  if (!isAdmin) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Somente administradores podem importar dados.",
    );
  }
  return { user: authenticated.user, isServiceRole: false };
}

export function recentPasswordAuthentication(
  claims: Record<string, unknown>,
): Date | null {
  const configured = Number(Deno.env.get("FACE_REAUTH_MAX_AGE_SECONDS"));
  const maxAgeSeconds = Number.isFinite(configured)
    ? Math.min(900, Math.max(30, Math.floor(configured)))
    : 300;
  const methods = Array.isArray(claims.amr) ? claims.amr : [];
  let latest = 0;
  for (const value of methods) {
    if (!value || typeof value !== "object") continue;
    const method = (value as Record<string, unknown>).method;
    const rawTimestamp = (value as Record<string, unknown>).timestamp;
    const timestamp = typeof rawTimestamp === "number"
      ? rawTimestamp
      : Number(rawTimestamp);
    if (method === "password" && Number.isFinite(timestamp)) {
      latest = Math.max(latest, timestamp);
    }
  }
  if (!latest) return null;
  const authenticatedAt = new Date(latest * 1000);
  const age = Date.now() - authenticatedAt.getTime();
  return age >= 0 && age <= maxAgeSeconds * 1000 ? authenticatedAt : null;
}

export async function verifyCurrentPassword(
  user: User,
  password: unknown,
): Promise<Date> {
  if (typeof password !== "string" || password.length < 1 || !user.email) {
    throw new AppError(
      409,
      "REAUTH_REQUIRED",
      "Confirme sua senha atual para recadastrar a facial.",
    );
  }

  const authClient = createClient(
    requiredSecret("SUPABASE_URL"),
    requiredSecret("SUPABASE_ANON_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data, error } = await authClient.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (error || data.user?.id !== user.id) {
    throw new AppError(
      401,
      "REAUTH_REQUIRED",
      "A senha informada está incorreta.",
    );
  }
  // The temporary session exists only in this in-memory client. Local sign-out
  // avoids revoking the member's other active sessions.
  await authClient.auth.signOut({ scope: "local" });
  return new Date();
}
