import { getSupabaseClient } from "../lib/supabase";

/** Cleans only records already inactivated by a verified update deletion. */
export async function runUpdatePhotoCleanup(): Promise<{ removed: number; failed: number }> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase não configurado.");
  const { data, error } = await client.functions.invoke("update-photo-cleanup", { body: {} });
  if (error || typeof data?.removed !== "number" || typeof data?.failed !== "number") {
    throw new Error("A atualização foi removida, mas a limpeza do arquivo será repetida.");
  }
  return { removed: data.removed, failed: data.failed };
}
