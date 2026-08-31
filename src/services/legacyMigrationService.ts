import { serializeAppState, STORAGE_KEY } from "../data/storage";
import { getSupabaseClient } from "../lib/supabase";
import type { AppState, PersistedAppState } from "../types";

const IMPORT_MARKER_PREFIX = "viu-atualizou:legacy-imported:";
const BACKUP_KEY = "viu-atualizou:legacy-backup";

async function sha256(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Este navegador não oferece suporte à verificação segura da migração.");
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function getLegacyImportId(state: AppState): Promise<string> {
  return sha256(serializeAppState(state));
}

export async function wasLegacyStateImported(state: AppState): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const id = await getLegacyImportId(state);
  return window.localStorage.getItem(`${IMPORT_MARKER_PREFIX}${id}`) === "done";
}

export async function importLegacyState(state: AppState): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("O Supabase ainda não foi configurado.");

  const serialized = serializeAppState(state);
  const payload = JSON.parse(serialized) as PersistedAppState;
  const idempotencyKey = await sha256(serialized);
  const { error } = await supabase.functions.invoke("legacy-import", {
    body: {
      source: "local-storage-v2",
      idempotencyKey,
      payload,
    },
  });

  if (error) {
    let message = "Os dados locais não foram importados. Nada foi apagado.";
    if ("context" in error && error.context instanceof Response) {
      try {
        const body = (await error.context.clone().json()) as { message?: string };
        if (body.message) message = body.message;
      } catch {
        // Keep the privacy-safe fallback; never include the serialized state.
      }
    }
    throw new Error(message);
  }

  if (typeof window !== "undefined") {
    try {
      // Preserve both the original key and an explicit backup until the user
      // independently confirms the shared database contains every record.
      window.localStorage.setItem(BACKUP_KEY, serialized);
      window.localStorage.setItem(`${IMPORT_MARKER_PREFIX}${idempotencyKey}`, "done");
      window.localStorage.setItem(
        `${IMPORT_MARKER_PREFIX}${idempotencyKey}:source-key`,
        STORAGE_KEY,
      );
    } catch {
      // Server import already succeeded; a local quota failure must not retry it
      // as a different batch because the idempotency checksum remains stable.
    }
  }
}

