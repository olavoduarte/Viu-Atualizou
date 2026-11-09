import { adminClient, authenticateUser, isServiceRoleRequest } from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import { errorResponse, json, preflight, requirePost } from "../_shared/http.ts";
import { nextRetryDelayMs, removePhotoObjects } from "../_shared/photoCleanupCore.ts";

const bucket = "update-photos";
const batchSize = 20;

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  try {
    requirePost(request);
    const serverRequest = await isServiceRoleRequest(request);
    const database = adminClient();
    if (!serverRequest) {
      const { user } = await authenticateUser(request);
      const { data: member, error } = await database.from("members")
        .select("id").eq("auth_user_id", user.id).eq("is_active", true).maybeSingle();
      if (error || !member) throw new AppError(403, "FORBIDDEN", "Membro ativo não encontrado.");
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const cutoff = new Date(now.getTime() - 60 * 60_000).toISOString();
    // A staged file is never activated after an hour. Claim it before deletion.
    const { data: expired, error: pendingError } = await database.from("update_photos")
      .select("id").eq("status", "pending").is("update_id", null).lt("created_at", cutoff).limit(batchSize);
    if (pendingError) throw pendingError;
    for (const row of expired ?? []) {
      const { error } = await database.from("update_photos")
        .update({ status: "deletion_pending", deleted_at: nowIso })
        .eq("id", row.id).eq("status", "pending").is("update_id", null).lt("created_at", cutoff);
      if (error) throw error;
    }

    const { data: candidates, error: readError } = await database.from("update_photos")
      .select("id,storage_path,thumbnail_path,cleanup_attempts")
      .eq("status", "deletion_pending")
      .lte("cleanup_locked_until", nowIso)
      .lte("cleanup_next_attempt_at", nowIso)
      .order("deleted_at", { ascending: true }).limit(batchSize);
    if (readError) throw readError;
    let removed = 0;
    let failed = 0;
    for (const row of candidates ?? []) {
      const token = crypto.randomUUID();
      const leaseUntil = new Date(Date.now() + 90_000).toISOString();
      const { data: claim, error: claimError } = await database.from("update_photos")
        .update({ cleanup_token: token, cleanup_locked_until: leaseUntil })
        .eq("id", row.id).eq("status", "deletion_pending")
        .lte("cleanup_locked_until", nowIso)
        .lte("cleanup_next_attempt_at", nowIso)
        .select("id").maybeSingle();
      if (claimError) throw claimError;
      if (!claim) continue;
      try {
        await removePhotoObjects(
          (paths) => database.storage.from(bucket).remove(paths),
          async () => {
            const { error } = await database.from("update_photos").delete()
              .eq("id", row.id).eq("status", "deletion_pending").eq("cleanup_token", token);
            if (error) throw error;
          },
          [row.storage_path, row.thumbnail_path],
        );
        removed += 1;
      } catch {
        failed += 1;
        const attempts = row.cleanup_attempts + 1;
        const retryAt = new Date(Date.now() + nextRetryDelayMs(row.cleanup_attempts)).toISOString();
        const { error } = await database.from("update_photos").update({
          cleanup_attempts: attempts,
          cleanup_next_attempt_at: retryAt,
          cleanup_locked_until: "1970-01-01T00:00:00.000Z",
          cleanup_token: null,
        }).eq("id", row.id).eq("status", "deletion_pending").eq("cleanup_token", token);
        if (error) throw error;
      }
    }
    return json(request, { removed, failed });
  } catch (error) {
    return errorResponse(request, error);
  }
});
