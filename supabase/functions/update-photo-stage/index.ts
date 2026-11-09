import { adminClient, authenticateUser } from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import { errorResponse, json, preflight, requirePost } from "../_shared/http.ts";

const bucket = "update-photos";
const limit = 2 * 1024 * 1024;

async function discard(database: ReturnType<typeof adminClient>, id: string, memberId?: string): Promise<boolean> {
  let query = database.from("update_photos").update({ status: "deletion_pending", deleted_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").is("update_id", null);
  if (memberId) query = query.eq("member_id", memberId);
  const { data: claimed, error } = await query.select("storage_path, thumbnail_path").maybeSingle();
  if (error) throw error;
  if (!claimed) return false;
  const { error: storageError } = await database.storage.from(bucket).remove([claimed.storage_path, claimed.thumbnail_path]);
  if (storageError) throw storageError;
  const { error: deleteError } = await database.from("update_photos").delete().eq("id", id).eq("status", "deletion_pending");
  if (deleteError) throw deleteError;
  return true;
}

async function cleanupExpired(database: ReturnType<typeof adminClient>): Promise<void> {
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data, error } = await database.from("update_photos").select("id")
    .is("update_id", null).eq("status", "pending").lt("created_at", cutoff).limit(20);
  if (error) return;
  for (const photo of data ?? []) {
    try {
      await discard(database, photo.id);
    } catch { /* Retry during a later upload. */ }
  }
}

function jpeg(file: File): Promise<boolean> {
  return file.slice(0, 3).arrayBuffer().then((buffer) => {
    const bytes = new Uint8Array(buffer);
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  });
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  try {
    requirePost(request);
    const { user } = await authenticateUser(request);
    const database = adminClient();
    const { data: member, error: memberError } = await database.from("members")
      .select("id").eq("auth_user_id", user.id).eq("is_active", true).single();
    if (memberError || !member) throw new AppError(403, "FORBIDDEN", "Membro ativo não encontrado.");
    if (request.headers.get("content-type")?.startsWith("application/json")) {
      const body = await request.json().catch(() => null);
      if (!body || body.action !== "discard" || typeof body.photoId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.photoId)) {
        throw new AppError(400, "BAD_REQUEST", "Solicitação inválida.");
      }
      await discard(database, body.photoId, member.id);
      return json(request, { discarded: true });
    }
    // Best effort: stale temporary objects must never become active later.
    await cleanupExpired(database);
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 5 * 1024 * 1024) {
      throw new AppError(413, "INVALID_IMAGE", "A requisição é muito grande.");
    }
    const form = await request.formData();
    const image = form.get("image");
    const thumbnail = form.get("thumbnail");
    if (!(image instanceof File) || !(thumbnail instanceof File) || image.size < 1 || thumbnail.size < 1 || image.size > limit || thumbnail.size > limit || !(await jpeg(image)) || !(await jpeg(thumbnail))) {
      throw new AppError(400, "INVALID_IMAGE", "Envie JPEGs válidos de até 2 MB.");
    }
    const id = crypto.randomUUID();
    const storagePath = `${user.id}/${id}.jpg`;
    const thumbnailPath = `${user.id}/${id}-thumb.jpg`;
    const digest = await crypto.subtle.digest("SHA-256", await image.arrayBuffer());
    const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const { error: rowError } = await database.from("update_photos").insert({ id, member_id: member.id, storage_path: storagePath, thumbnail_path: thumbnailPath, mime_type: "image/jpeg", file_size: image.size, sha256 });
    if (rowError) throw rowError;
    try {
      for (const [path, file] of [[storagePath, image], [thumbnailPath, thumbnail]] as const) {
        const { error } = await database.storage.from(bucket).upload(path, file, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
      }
      return json(request, { photoId: id });
    } catch (error) {
      // Keep the row if Storage deletion fails so an expiry sweep can retry.
      await discard(database, id, member.id).catch(() => {});
      throw error;
    }
  } catch (error) {
    return errorResponse(request, error);
  }
});
