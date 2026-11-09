import { getSupabaseClient } from "../lib/supabase";
import type { MomentPhoto } from "../utils/momentPhoto";

export async function stageMomentPhoto(photo: MomentPhoto): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase não configurado.");
  const body = new FormData();
  body.append("image", photo.image, "moment.jpg");
  body.append("thumbnail", photo.thumbnail, "moment-thumb.jpg");
  const { data, error } = await client.functions.invoke("update-photo-stage", { body });
  if (error || typeof data?.photoId !== "string") throw new Error("Não foi possível preparar a foto. Tente novamente.");
  return data.photoId;
}

export async function discardMomentPhoto(photoId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase não configurado.");
  const { error } = await client.functions.invoke("update-photo-stage", {
    body: { photoId, action: "discard" },
  });
  if (error) throw new Error("Não foi possível descartar a foto temporária.");
}
