/** Processamento local de fotografias de momentos, sem armazenar dados no navegador. */
export interface MomentPhoto {
  image: Blob;
  thumbnail: Blob;
}

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("Não foi possível processar a imagem.")),
    "image/jpeg", quality,
  ));
}

function draw(image: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não conseguiu processar a imagem.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function processMomentPhoto(file: File): Promise<MomentPhoto> {
  if (file.size > MAX_INPUT_BYTES) throw new Error("Escolha uma imagem de até 15 MB.");
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
  const png = [137,80,78,71,13,10,26,10].every((byte, index) => signature[index] === byte);
  const webp = String.fromCharCode(...signature.slice(0, 4)) === "RIFF" && String.fromCharCode(...signature.slice(8, 12)) === "WEBP";
  if (!jpeg && !png && !webp) throw new Error("Formato não suportado. Escolha uma imagem JPEG, PNG ou WebP; converta fotos HEIC para JPEG.");
  let image: ImageBitmap;
  try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("Não foi possível abrir a imagem escolhida."); }
  try {
    if (image.width * image.height > 40_000_000) throw new Error("A imagem é muito grande para ser processada com segurança.");
    const canvas = draw(image, 1920);
    let output = await encode(canvas, 0.85);
    for (const quality of [0.75, 0.65, 0.5]) {
      if (output.size <= MAX_OUTPUT_BYTES) break;
      output = await encode(canvas, quality);
    }
    if (output.size > MAX_OUTPUT_BYTES) throw new Error("Não foi possível reduzir a imagem ao tamanho permitido.");
    return { image: output, thumbnail: await encode(draw(image, 480), 0.75) };
  } finally { image.close(); }
}
