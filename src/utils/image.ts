import type { Area } from "react-easy-crop";

export const MAX_PROFILE_DATA_BYTES = 2_500_000;
const SUPPORTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function validateProfilePhoto(file: File): void {
  if (!SUPPORTED_TYPES.includes(file.type)) throw new Error("Escolha uma imagem JPEG, PNG ou WebP.");
  if (file.size > 10 * 1024 * 1024) throw new Error("A foto deve ter no máximo 10 MB.");
}

export function loadPhoto(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Não foi possível abrir esta imagem."));
    image.src = source;
  });
}

export async function cropProfilePhoto(source: string, crop: Area, rotation: number): Promise<string> {
  const image = await loadPhoto(source);
  const radians = rotation * Math.PI / 180;
  const width = Math.abs(Math.cos(radians) * image.naturalWidth) + Math.abs(Math.sin(radians) * image.naturalHeight);
  const height = Math.abs(Math.sin(radians) * image.naturalWidth) + Math.abs(Math.cos(radians) * image.naturalHeight);
  let size = Math.max(1, Math.floor(Math.min(512, crop.width, crop.height)));
  while (size >= 1) {
    const output = document.createElement("canvas"); output.width = size; output.height = size;
    const target = output.getContext("2d");
    if (!target) throw new Error("O navegador não conseguiu processar a foto.");
    target.fillStyle = "#fff"; target.fillRect(0, 0, size, size);
    target.scale(size / crop.width, size / crop.height);
    target.translate(-crop.x + width / 2, -crop.y + height / 2);
    target.rotate(radians);
    target.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    for (const quality of [0.92, 0.85, 0.75, 0.65, 0.5]) {
      const result = output.toDataURL("image/jpeg", quality);
      if (new TextEncoder().encode(result).length <= MAX_PROFILE_DATA_BYTES) return result;
    }
    if (size <= 64) break;
    size = Math.floor(size * 0.8);
  }
  throw new Error("Não foi possível reduzir a foto para o limite permitido.");
}
