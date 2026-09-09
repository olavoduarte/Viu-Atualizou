import { adminClient } from "../_shared/auth.ts";
import { AppError } from "../_shared/errors.ts";
import { errorResponse, json, preflight, readJsonObject, requirePost } from "../_shared/http.ts";
import { DescriptorFacialService, parseFaceDescriptor } from "../_shared/facialService.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  try {
    requirePost(request);
    const body = await readJsonObject(request);
    const descriptor = parseFaceDescriptor(body.descriptor);
    const database = adminClient();
    const { data: match, error: matchError } = await database.rpc("find_face_descriptor_match", { p_auth_user_id: null, p_descriptor: descriptor, p_include_self: true });
    if (matchError) throw new AppError(500, "DATABASE_ERROR", "Não foi possível consultar as faciais cadastradas.");
    if (!match?.member_id) throw new AppError(403, "FACE_NOT_RECOGNIZED", "Não foi possível reconhecer o usuário. Tente novamente.");
    const { data: member, error: memberError } = await database.from("members").select("email,is_active").eq("id", match.member_id).maybeSingle();
    if (memberError || !member?.is_active || !member.email) throw new AppError(403, "FACE_NOT_RECOGNIZED", "Não foi possível reconhecer o usuário. Tente novamente.");
    const facial = new DescriptorFacialService();
    if (!facial.isMatch(Number(match.distance))) throw new AppError(403, "FACE_NOT_RECOGNIZED", "Não foi possível reconhecer o usuário. Tente novamente.");
    const { data: link, error: linkError } = await database.auth.admin.generateLink({ type: "magiclink", email: member.email });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || typeof tokenHash !== "string") throw new AppError(500, "AUTH_ERROR", "Não foi possível criar sua sessão facial.");
    return json(request, { tokenHash });
  } catch (error) { return errorResponse(request, error); }
});
