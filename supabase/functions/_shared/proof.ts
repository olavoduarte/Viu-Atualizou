export function createOpaqueToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function proofTtlSeconds(): number {
  const value = Number(Deno.env.get("FACE_PROOF_TTL_SECONDS"));
  return Number.isFinite(value)
    ? Math.min(120, Math.max(15, Math.floor(value)))
    : 60;
}
