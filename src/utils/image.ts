const MAX_SOURCE_SIZE = 10 * 1024 * 1024;
const MAX_DIMENSION = 512;
const MAX_DATA_URL_LENGTH = 750_000;

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A imagem selecionada não pôde ser aberta."));
    image.src = dataUrl;
  });
}

export async function prepareProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem.");
  }
  if (file.size > MAX_SOURCE_SIZE) {
    throw new Error("A foto deve ter no máximo 10 MB.");
  }

  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
    reader.readAsDataURL(file);
  });
  const image = await loadImage(source);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Seu navegador não conseguiu processar a foto.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  let result = canvas.toDataURL("image/jpeg", 0.82);
  if (result.length > MAX_DATA_URL_LENGTH) {
    result = canvas.toDataURL("image/jpeg", 0.62);
  }
  if (result.length > MAX_DATA_URL_LENGTH) {
    throw new Error("A foto ainda ficou grande demais. Escolha uma imagem menor.");
  }
  return result;
}
