import { getSupabaseClient } from "../lib/supabase";
import type { Update } from "../types";

const BUCKET = "update-photos";
const URL_TTL_SECONDS = 60 * 60;

export interface UpdatePhotoView {
  id: string;
  updateId: string;
  memberId: string;
  storagePath: string;
  thumbnailPath: string;
  thumbnailUrl: string;
  imageUrl: string;
}

interface PhotoRow {
  id: string;
  update_id: string | null;
  member_id: string;
  storage_path: string;
  thumbnail_path: string;
}

/** The row and its temporary URL are both obtained using the user's session. */
export async function loadUpdatePhotos(updates: Update[]): Promise<Record<string, UpdatePhotoView>> {
  const client = getSupabaseClient();
  if (!client || updates.length === 0) return {};
  const allowed = new Map(updates.map((update) => [update.id, update.membroId]));
  const { data, error } = await client.from("update_photos")
    .select("id,update_id,member_id,storage_path,thumbnail_path")
    .eq("status", "active");
  if (error) throw new Error("Não foi possível carregar as fotografias das atualizações.");
  const rows = ((data ?? []) as PhotoRow[]).filter((row) =>
    row.update_id && allowed.get(row.update_id) === row.member_id,
  );
  if (!rows.length) return {};
  const paths = rows.map((row) => row.thumbnail_path);
  const { data: signed, error: signError } = await client.storage.from(BUCKET).createSignedUrls(paths, URL_TTL_SECONDS);
  if (signError) throw new Error("Não foi possível abrir as fotografias privadas.");
  const fullPaths = rows.map((row) => row.storage_path);
  const { data: fullSigned, error: fullSignError } = await client.storage.from(BUCKET).createSignedUrls(fullPaths, URL_TTL_SECONDS);
  if (fullSignError) throw new Error("Não foi possível abrir as fotografias privadas.");
  const result: Record<string, UpdatePhotoView> = {};
  for (const [index, row] of rows.entries()) {
    const url = signed?.[index]?.signedUrl;
    const imageUrl = fullSigned?.[index]?.signedUrl;
    if (!row.update_id || !url || signed?.[index]?.error || !imageUrl || fullSigned?.[index]?.error) continue;
    result[row.update_id] = {
      id: row.id,
      updateId: row.update_id,
      memberId: row.member_id,
      storagePath: row.storage_path,
      thumbnailPath: row.thumbnail_path,
      thumbnailUrl: url,
      imageUrl,
    };
  }
  return result;
}

/** Full-size files are signed only when the viewer is opened. */
export async function signFullUpdatePhoto(photo: UpdatePhotoView): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Entre novamente para visualizar a fotografia.");
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(photo.storagePath, URL_TTL_SECONDS);
  if (error || !data?.signedUrl) throw new Error("Não foi possível abrir esta fotografia.");
  return data.signedUrl;
}
