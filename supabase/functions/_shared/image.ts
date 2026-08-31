import { AppError } from "./errors.ts";

export interface FaceImage {
  bytes: Uint8Array;
  mimeType: "image/jpeg" | "image/png";
}

const DEFAULT_MAX_BYTES = 6 * 1024 * 1024;

function maxBytes(): number {
  const configured = Number(Deno.env.get("FACE_IMAGE_MAX_BYTES"));
  return Number.isFinite(configured) && configured >= 1024
    ? Math.min(configured, DEFAULT_MAX_BYTES)
    : DEFAULT_MAX_BYTES;
}

function decodeBase64(base64: string): Uint8Array {
  const compact = base64.replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) {
    throw new AppError(400, "INVALID_IMAGE", "A imagem enviada é inválida.");
  }
  const estimatedBytes = Math.floor(compact.length * 0.75);
  if (estimatedBytes > maxBytes()) {
    throw new AppError(413, "INVALID_IMAGE", "A imagem é muito grande.");
  }
  try {
    const binary = atob(compact);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    throw new AppError(400, "INVALID_IMAGE", "A imagem enviada é inválida.");
  }
}

function detectedMime(bytes: Uint8Array): FaceImage["mimeType"] | null {
  if (
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    bytes.length >= png.length &&
    png.every((value, index) => bytes[index] === value)
  ) {
    return "image/png";
  }
  return null;
}

export async function parseFaceImage(
  value: unknown,
  declaredMime?: unknown,
): Promise<FaceImage> {
  if (value instanceof Blob) {
    if (value.size > maxBytes()) {
      throw new AppError(413, "INVALID_IMAGE", "A imagem é muito grande.");
    }
    const mime = value.type || declaredMime;
    if (mime !== "image/jpeg" && mime !== "image/png") {
      throw new AppError(415, "INVALID_IMAGE", "Use uma imagem JPEG ou PNG.");
    }
    const bytes = new Uint8Array(await value.arrayBuffer());
    if (bytes.length < 1024) {
      throw new AppError(
        400,
        "INVALID_IMAGE",
        "A imagem capturada está vazia ou incompleta.",
      );
    }
    const actualMime = detectedMime(bytes);
    if (!actualMime || actualMime !== mime) {
      throw new AppError(
        415,
        "INVALID_IMAGE",
        "O formato real da imagem é inválido.",
      );
    }
    return { bytes, mimeType: actualMime };
  }

  if (typeof value !== "string" || value.length === 0) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "Capture uma imagem para continuar.",
    );
  }

  const dataUrl = /^data:([^;,]+);base64,(.*)$/s.exec(value);
  const suppliedMime = dataUrl?.[1] ?? declaredMime;
  if (suppliedMime !== "image/jpeg" && suppliedMime !== "image/png") {
    throw new AppError(
      415,
      "INVALID_IMAGE",
      "Use uma imagem JPEG ou PNG.",
    );
  }
  const bytes = decodeBase64(dataUrl?.[2] ?? value);
  if (bytes.length < 1024) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "A imagem capturada está vazia ou incompleta.",
    );
  }
  if (bytes.length > maxBytes()) {
    throw new AppError(413, "INVALID_IMAGE", "A imagem é muito grande.");
  }
  const actualMime = detectedMime(bytes);
  if (!actualMime || actualMime !== suppliedMime) {
    throw new AppError(
      415,
      "INVALID_IMAGE",
      "O formato real da imagem é inválido.",
    );
  }
  return { bytes, mimeType: actualMime };
}
