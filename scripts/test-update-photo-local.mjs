/** Local-only integration test. Never points at a linked Supabase project. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";

const imagePath = process.argv[2];
if (!imagePath) throw new Error("Informe uma foto de teste local.");
const api = "http://127.0.0.1:54321";
const status = execFileSync("powershell.exe", ["-NoProfile", "-Command", "supabase status -o env"], { encoding: "utf8" });
function secret(key) {
  const match = new RegExp(`^${key}="?([^"\r\n]+)"?`, "m").exec(status);
  if (!match) throw new Error(`Supabase local sem ${key}`);
  return match[1];
}
if (secret("API_URL") !== api) throw new Error("O teste só pode usar o Supabase local.");
const admin = createClient(api, secret("SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const anonKey = secret("ANON_KEY");
const client = createClient(api, anonKey, { auth: { persistSession: false } });
const psql = (sql) => execFileSync("C:/Program Files/PostgreSQL/18/bin/psql.exe", [
  "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-Atc", sql,
], { encoding: "utf8", env: { ...process.env, PGPASSWORD: "postgres" } }).trim();
assert.equal(psql("select public from storage.buckets where id='update-photos'"), "f", "Bucket deve ser privado");

const userId = randomUUID();
const memberId = randomUUID();
const email = `photo-test-${userId}@example.invalid`;
const password = randomBytes(24).toString("hex");
let browser;
const photoIds = [];
const updateIds = [];
try {
  const { error: authError } = await admin.auth.admin.createUser({ id: userId, email, password, email_confirm: true });
  if (authError) throw authError;
  const { error: memberError } = await admin.from("members").insert({ id: memberId, slug: `photo-test-${userId}`, auth_user_id: userId, nome: "Teste Foto Local", email });
  if (memberError) throw memberError;
  psql(`insert into private.face_enrollments(member_id,provider,provider_person_id,provider_persisted_face_id,model_version) values ('${memberId}','local-test-mock','${userId}','${userId}','test')`);
  const { data: login, error: loginError } = await client.auth.signInWithPassword({ email, password });
  if (loginError || !login.session) throw loginError ?? new Error("Login local falhou");

  browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5188/", { waitUntil: "domcontentloaded" });
  const raw = await readFile(imagePath);
  const photo = await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const { processMomentPhoto } = await import("/src/utils/momentPhoto.ts");
    const result = await processMomentPhoto(new File([data], "test.png", { type: "image/png" }));
    const bytes = async (blob) => Array.from(new Uint8Array(await blob.arrayBuffer()));
    return { image: await bytes(result.image), thumbnail: await bytes(result.thumbnail) };
  }, raw.toString("base64"));
  const image = new Uint8Array(photo.image);
  const thumbnail = new Uint8Array(photo.thumbnail);
  const missingProof = await client.rpc("execute_verified_operation", {
    p_action: "CREATE_UPDATE", p_payload: { tipo: "Aviso", aula: "", sala: "", local: "", descricao: "sem facial", dataHora: new Date().toISOString() },
    p_verification_token: "0".repeat(64), p_idempotency_key: randomUUID(),
  });
  assert.ok(missingProof.error, "Atualização sem prova facial deve falhar");
  async function verified(action, operationPayload) {
    const verificationToken = randomBytes(32).toString("hex");
    const { error: proofError } = await admin.rpc("issue_face_verification_proof", {
      p_auth_user_id: userId, p_action: action, p_payload: operationPayload,
      p_token_hash: createHash("sha256").update(verificationToken).digest("hex"),
      p_provider: "local-test-mock", p_confidence: 0.9,
      p_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    if (proofError) throw proofError;
    const { data, error } = await client.rpc("execute_verified_operation", {
      p_action: action, p_payload: operationPayload,
      p_verification_token: verificationToken, p_idempotency_key: randomUUID(),
    });
    if (error) throw error;
    return data;
  }
  async function stage() {
    const form = new FormData();
    form.append("image", new Blob([image], { type: "image/jpeg" }), "moment.jpg");
    form.append("thumbnail", new Blob([thumbnail], { type: "image/jpeg" }), "thumb.jpg");
    const { data, error } = await client.functions.invoke("update-photo-stage", { body: form });
    if (error) throw error;
    assert.ok(data.photoId);
    photoIds.push(data.photoId);
    return data.photoId;
  }
  const photoId = await stage();
  const { data: pending, error: pendingError } = await admin.from("update_photos").select("*").eq("id", photoId).single();
  if (pendingError) throw pendingError;
  assert.equal(pending.status, "pending");
  assert.equal(pending.member_id, memberId);
  assert.equal(pending.sha256, createHash("sha256").update(image).digest("hex"));
  const { data: object, error: objectError } = await admin.storage.from("update-photos").download(pending.storage_path);
  if (objectError) throw objectError;
  assert.deepEqual(new Uint8Array(await object.arrayBuffer()), image);
  const { data: thumb, error: thumbError } = await admin.storage.from("update-photos").download(pending.thumbnail_path);
  if (thumbError) throw thumbError;
  assert.deepEqual(new Uint8Array(await thumb.arrayBuffer()), thumbnail);
  const { data: anonymousObject } = await createClient(api, anonKey).storage.from("update-photos").download(pending.storage_path);
  assert.equal(anonymousObject, null, "Arquivo pendente não deve ser público");
  const invalid = new FormData();
  invalid.append("image", new Blob(["invalid"], { type: "image/jpeg" }), "bad.jpg");
  invalid.append("thumbnail", new Blob([thumbnail], { type: "image/jpeg" }), "thumb.jpg");
  const invalidStage = await client.functions.invoke("update-photo-stage", { body: invalid });
  assert.ok(invalidStage.error, "JPEG inválido deve falhar");

  const payload = { tipo: "Aviso", aula: "", sala: "", local: "", descricao: "Teste de integração local", dataHora: new Date().toISOString(), photoId };
  const token = randomBytes(32).toString("hex");
  const { error: proofError } = await admin.rpc("issue_face_verification_proof", {
    p_auth_user_id: userId, p_action: "CREATE_UPDATE", p_payload: payload,
    p_token_hash: createHash("sha256").update(token).digest("hex"),
    p_provider: "local-test-mock", p_confidence: 0.9,
    p_expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  if (proofError) throw proofError;
  const bad = await client.rpc("execute_verified_operation", { p_action: "CREATE_UPDATE", p_payload: { ...payload, descricao: "alterado" }, p_verification_token: token, p_idempotency_key: randomUUID() });
  assert.ok(bad.error, "Payload diferente não pode usar a prova");
  const { data: result, error: executeError } = await client.rpc("execute_verified_operation", { p_action: "CREATE_UPDATE", p_payload: payload, p_verification_token: token, p_idempotency_key: randomUUID() });
  if (executeError) throw executeError;
  const updateId = result?.entity?.id ?? result?.entityId ?? result?.entity_id;
  assert.ok(updateId, `Operação sem ID: ${JSON.stringify(result)}`);
  updateIds.push(updateId);
  const { data: active, error: activeError } = await admin.from("update_photos").select("status, update_id").eq("id", photoId).single();
  if (activeError) throw activeError;
  assert.equal(active.status, "active");
  assert.equal(active.update_id, updateId);
  const activeDiscard = await client.functions.invoke("update-photo-stage", { body: { action: "discard", photoId } });
  assert.equal(activeDiscard.error, null);
  const { data: stillActive } = await admin.from("update_photos").select("status").eq("id", photoId).single();
  assert.equal(stillActive.status, "active", "Descarte não pode remover foto publicada");
  const { data: update, error: updateError } = await admin.from("updates").select("id,descricao").eq("id", updateId).single();
  if (updateError) throw updateError;
  assert.equal(update.descricao, payload.descricao);
  const { error: activityError } = await client.rpc("touch_session_activity");
  if (activityError) throw activityError;
  const { data: visible, error: visibleError } = await client.from("update_photos").select("update_id,member_id,storage_path,thumbnail_path").eq("status", "active").eq("update_id", updateId).single();
  if (visibleError) throw visibleError;
  assert.equal(visible.member_id, memberId);
  const { data: signedThumb, error: signedThumbError } = await client.storage.from("update-photos").createSignedUrls([visible.thumbnail_path], 3600);
  if (signedThumbError || !signedThumb?.[0]?.signedUrl) throw signedThumbError ?? new Error("Falha ao assinar miniatura");
  const thumbResponse = await fetch(signedThumb[0].signedUrl);
  assert.equal(thumbResponse.status, 200);
  assert.deepEqual(new Uint8Array(await thumbResponse.arrayBuffer()), thumbnail);
  const { data: signedFull, error: signedFullError } = await client.storage.from("update-photos").createSignedUrl(visible.storage_path, 3600);
  if (signedFullError || !signedFull?.signedUrl) throw signedFullError ?? new Error("Falha ao assinar foto completa");
  const fullResponse = await fetch(signedFull.signedUrl);
  assert.equal(fullResponse.status, 200);
  assert.deepEqual(new Uint8Array(await fullResponse.arrayBuffer()), image);
  const browserRead = await page.evaluate(async ({ email, password, updateId, memberId, timestamp }) => {
    const { getSupabaseClient } = await import("/src/lib/supabase.ts");
    const { loadUpdatePhotos, signFullUpdatePhoto } = await import("/src/services/updatePhotoReadService.ts");
    const browserClient = getSupabaseClient();
    if (!browserClient || browserClient.supabaseUrl !== "http://127.0.0.1:54321") throw new Error("Browser não usa Supabase local");
    const { error: loginError } = await browserClient.auth.signInWithPassword({ email, password });
    if (loginError) throw loginError;
    const { error: activityError } = await browserClient.rpc("touch_session_activity");
    if (activityError) throw activityError;
    const update = { id: updateId, membroId: memberId, tipo: "Aviso", aula: "", sala: "", local: "", descricao: "", dataHora: timestamp, createdAt: timestamp };
    const result = await loadUpdatePhotos([update]);
    const wrong = await loadUpdatePhotos([{ ...update, membroId: "00000000-0000-0000-0000-000000000000" }]);
    if (Object.keys(wrong).length) throw new Error("Foto associada ao membro errado");
    if (!result[updateId]) throw new Error("Foto autenticada ausente no store");
    const fullUrl = await signFullUpdatePhoto(result[updateId]);
    return { thumbnailUrl: result[updateId].thumbnailUrl, fullUrl };
  }, { email, password, updateId, memberId, timestamp: payload.dataHora });
  assert.ok(browserRead.thumbnailUrl.includes("/storage/v1/"));
  assert.ok(browserRead.fullUrl.includes("/storage/v1/"));
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("http://127.0.0.1:5188/", { waitUntil: "domcontentloaded" });
  await page.locator(".isel-root").waitFor({ timeout: 15_000 });
  assert.equal(await page.locator('img[alt="Foto da atualização atual"]').count(), 1);
  for (const width of [320, 375, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    const bounds = await page.locator(".isel-root").evaluate((element) => ({ width: element.getBoundingClientRect().width, scrollWidth: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    assert.ok(bounds.width <= width && bounds.scrollWidth <= bounds.viewport + 1, `Overflow at ${width}px: ${JSON.stringify(bounds)}`);
    if (width === 375 || width === 1440) {
      await page.locator(".isel-root").scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(tmpdir(), `viu-photo-gallery-${width}.png`) });
      if (width === 375) {
        await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
        await page.screenshot({ path: join(tmpdir(), "viu-photo-gallery-375-dark.png") });
        await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
      }
    }
  }
  await page.getByRole("button", { name: "Ampliar foto da atualização atual" }).click();
  await page.getByRole("dialog", { name: "Foto da atualização" }).locator("img").waitFor();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.goto("http://127.0.0.1:5188/historico", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Ver foto" }).waitFor({ timeout: 15_000 });
  assert.equal(await page.locator('article img[src*="storage/v1"]').count(), 0, "Histórico não deve conter miniaturas");
  await page.getByRole("button", { name: "Ver foto" }).click();
  await page.getByRole("dialog", { name: "Foto da atualização" }).locator("img").waitFor();
  assert.deepEqual(pageErrors, [], `Erros no navegador: ${pageErrors.join("; ")}`);
  const repeated = await client.rpc("execute_verified_operation", { p_action: "CREATE_UPDATE", p_payload: payload, p_verification_token: token, p_idempotency_key: randomUUID() });
  assert.ok(repeated.error, "A prova não pode ser reutilizada");
  const secondToken = randomBytes(32).toString("hex");
  const { error: secondProofError } = await admin.rpc("issue_face_verification_proof", {
    p_auth_user_id: userId, p_action: "CREATE_UPDATE", p_payload: payload,
    p_token_hash: createHash("sha256").update(secondToken).digest("hex"),
    p_provider: "local-test-mock", p_confidence: 0.9,
    p_expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  if (secondProofError) throw secondProofError;
  const reusedPhoto = await client.rpc("execute_verified_operation", { p_action: "CREATE_UPDATE", p_payload: payload, p_verification_token: secondToken, p_idempotency_key: randomUUID() });
  assert.ok(reusedPhoto.error, "Foto publicada não pode ser vinculada a outra atualização");

  const editPayload = { id: updateId, tipo: "Aviso", aula: "", sala: "", local: "Faculdade", descricao: "Atualização editada com fotografia preservada", dataHora: payload.dataHora };
  await verified("UPDATE_UPDATE", editPayload);
  const { data: afterEdit } = await admin.from("update_photos").select("status,update_id,storage_path,thumbnail_path").eq("id", photoId).single();
  assert.equal(afterEdit.status, "active");
  assert.equal(afterEdit.update_id, updateId);
  assert.equal(afterEdit.storage_path, pending.storage_path);
  assert.equal(afterEdit.thumbnail_path, pending.thumbnail_path);
  const forgedEdit = await admin.rpc("issue_face_verification_proof", {
    p_auth_user_id: userId, p_action: "UPDATE_UPDATE", p_payload: { ...editPayload, photoId },
    p_token_hash: createHash("sha256").update(randomBytes(32)).digest("hex"),
    p_provider: "local-test-mock", p_confidence: 0.9,
    p_expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  assert.ok(forgedEdit.error, "Edição não pode substituir a foto sem operação protegida");
  const directStorageRemoval = await client.storage.from("update-photos").remove([pending.storage_path, pending.thumbnail_path]);
  const { data: afterDirectStorage } = await admin.storage.from("update-photos").download(pending.storage_path);
  assert.ok(afterDirectStorage, `Usuário apagou o arquivo diretamente: ${directStorageRemoval.error?.message ?? "sem erro"}`);
  const directMetadataRemoval = await client.from("update_photos").delete().eq("id", photoId);
  const { data: afterDirectMetadata } = await admin.from("update_photos").select("id").eq("id", photoId).single();
  assert.ok(afterDirectMetadata, `Usuário apagou metadados diretamente: ${directMetadataRemoval.error?.message ?? "sem erro"}`);
  const unauthCleanup = await createClient(api, anonKey).functions.invoke("update-photo-cleanup", { body: {} });
  assert.ok(unauthCleanup.error, "Limpeza sem sessão ou chave de serviço deve ser rejeitada");
  const activeCleanup = await client.functions.invoke("update-photo-cleanup", { body: {} });
  assert.equal(activeCleanup.error, null);
  const { data: afterActiveCleanup } = await admin.from("update_photos").select("status").eq("id", photoId).single();
  assert.equal(afterActiveCleanup.status, "active", "Endpoint não pode excluir foto ativa");
  const unverifiedDelete = await client.rpc("execute_verified_operation", { p_action: "DELETE_UPDATE", p_payload: { id: updateId }, p_verification_token: "0".repeat(64), p_idempotency_key: randomUUID() });
  assert.ok(unverifiedDelete.error, "Exclusão sem facial deve falhar");
  const { data: beforeDelete } = await admin.from("update_photos").select("status").eq("id", photoId).single();
  assert.equal(beforeDelete.status, "active");

  await verified("DELETE_UPDATE", { id: updateId });
  const { data: inactive, error: inactiveError } = await admin.from("update_photos")
    .select("status,update_id,deleted_at").eq("id", photoId).single();
  if (inactiveError) throw inactiveError;
  assert.equal(inactive.status, "deletion_pending");
  assert.equal(inactive.update_id, null);
  assert.ok(inactive.deleted_at);
  const { data: revoked } = await client.from("update_photos").select("id").eq("id", photoId);
  assert.equal(revoked.length, 0, "Foto excluída deve sumir da leitura autenticada imediatamente");
  const { data: deletedUpdate } = await admin.from("updates").select("id").eq("id", updateId);
  assert.equal(deletedUpdate.length, 0);
  if (process.env.PHOTO_TEST_STORAGE_OUTAGE === "1") {
    const docker = "C:/Users/olavo/AppData/Local/Programs/DockerDesktop/resources/bin/docker.exe";
    const storageContainer = "supabase_storage_Viu-Atualizou";
    const running = execFileSync(docker, ["ps", "--format", "{{.Names}}"], { encoding: "utf8" });
    if (!running.split(/\r?\n/).includes(storageContainer)) throw new Error("Container local de Storage não encontrado; recuso interromper outro serviço.");
    execFileSync(docker, ["stop", storageContainer]);
    try {
      const outage = await client.functions.invoke("update-photo-cleanup", { body: {} });
      assert.ok(outage.error || outage.data?.failed > 0, "Falha de Storage deve manter limpeza pendente");
      const { data: queued } = await admin.from("update_photos").select("status,cleanup_attempts,cleanup_next_attempt_at").eq("id", photoId).single();
      assert.equal(queued.status, "deletion_pending");
      assert.ok(queued.cleanup_attempts >= 1);
      assert.ok(new Date(queued.cleanup_next_attempt_at).getTime() > Date.now());
    } finally {
      execFileSync(docker, ["start", storageContainer]);
    }
    let storageReady = false;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const { data } = await admin.storage.from("update-photos").download(pending.storage_path);
      if (data) { storageReady = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(storageReady, "Storage local não voltou após o teste de falha");
    // The retry delay is tested above; make the local fixture eligible again.
    psql(`update public.update_photos set cleanup_next_attempt_at='epoch',cleanup_locked_until='epoch',cleanup_token=null where id='${photoId}' and status='deletion_pending'`);
  }
  const { data: cleanResult, error: cleanError } = await client.functions.invoke("update-photo-cleanup", { body: {} });
  if (cleanError) throw cleanError;
  assert.ok(cleanResult.removed >= 1);
  const { data: removedRow } = await admin.from("update_photos").select("id").eq("id", photoId);
  assert.equal(removedRow.length, 0);
  const { data: removedFull } = await admin.storage.from("update-photos").download(pending.storage_path);
  const { data: removedThumb } = await admin.storage.from("update-photos").download(pending.thumbnail_path);
  assert.equal(removedFull, null);
  assert.equal(removedThumb, null);
  assert.notEqual((await fetch(signedFull.signedUrl)).status, 200, "URL assinada não deve servir arquivo removido");
  await page.goto("http://127.0.0.1:5188/", { waitUntil: "domcontentloaded" });
  await page.getByText("O grupo ainda está quieto").waitFor({ timeout: 15_000 });
  assert.equal(await page.locator(".isel-root").count(), 0, "Galeria deve desaparecer após exclusão");
  assert.equal(await page.locator('img[alt="Foto da atualização atual"]').count(), 0);
  await page.goto("http://127.0.0.1:5188/historico", { waitUntil: "domcontentloaded" });
  await page.getByText("Histórico vazio").waitFor({ timeout: 15_000 });
  assert.equal(await page.getByRole("button", { name: "Ver foto" }).count(), 0);

  const abandonedId = await stage();
  const { data: abandoned } = await admin.from("update_photos").select("storage_path, thumbnail_path").eq("id", abandonedId).single();
  const discarded = await client.functions.invoke("update-photo-stage", { body: { action: "discard", photoId: abandonedId } });
  assert.equal(discarded.error, null);
  const { data: vanished } = await admin.from("update_photos").select("id").eq("id", abandonedId);
  assert.equal(vanished.length, 0);
  const { data: removedObject } = await admin.storage.from("update-photos").download(abandoned.storage_path);
  assert.equal(removedObject, null);

  const expiredId = await stage();
  const { data: expiredPhoto } = await admin.from("update_photos")
    .select("storage_path,thumbnail_path").eq("id", expiredId).single();
  psql(`update public.update_photos set created_at=now()-interval '2 hours' where id='${expiredId}' and status='pending'`);
  const { data: expiredCleanup, error: expiredCleanupError } = await client.functions.invoke("update-photo-cleanup", { body: {} });
  if (expiredCleanupError) throw expiredCleanupError;
  assert.ok(expiredCleanup.removed >= 1, "Upload temporário expirado deve ser limpo");
  const { data: expiredRow } = await admin.from("update_photos").select("id").eq("id", expiredId);
  assert.equal(expiredRow.length, 0);
  for (const path of [expiredPhoto.storage_path, expiredPhoto.thumbnail_path]) {
    const { data: expiredObject } = await admin.storage.from("update-photos").download(path);
    assert.equal(expiredObject, null, "Arquivo temporário expirado não pode permanecer no Storage");
  }
  process.stdout.write("PASS: criação, leitura privada, edição preservando foto, exclusão facial simulada, inativação, remoção física e bloqueio de acesso direto.\n");
} finally {
  if (browser) await browser.close();
  for (const id of updateIds) await admin.from("updates").delete().eq("id", id);
  for (const id of photoIds) {
    const { data } = await admin.from("update_photos").select("storage_path,thumbnail_path").eq("id", id).maybeSingle();
    if (data) {
      const { error: removalError } = await admin.storage.from("update-photos").remove([data.storage_path, data.thumbnail_path]);
      // Keep metadata for the scheduled retry if Storage is still unavailable.
      if (!removalError) await admin.from("update_photos").delete().eq("id", id);
    }
  }
  psql(`delete from private.face_enrollments where member_id='${memberId}'`);
  await admin.from("members").delete().eq("id", memberId);
  await admin.auth.admin.deleteUser(userId);
}
