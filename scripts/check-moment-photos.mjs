import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const files = process.argv.slice(2);
if (!files.length) throw new Error("Informe os caminhos das fotos locais.");
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5188/", { waitUntil: "domcontentloaded" });
  for (const path of files) {
    const bytes = await readFile(path);
    const result = await page.evaluate(async (base64) => {
      const raw = atob(base64);
      const data = Uint8Array.from(raw, (character) => character.charCodeAt(0));
      const { processMomentPhoto } = await import("/src/utils/momentPhoto.ts");
      const photo = await processMomentPhoto(new File([data], "teste.png", { type: "image/png" }));
      const main = await createImageBitmap(photo.image);
      const thumb = await createImageBitmap(photo.thumbnail);
      const result = { width: main.width, height: main.height, imageBytes: photo.image.size, thumbWidth: thumb.width, thumbHeight: thumb.height, thumbnailBytes: photo.thumbnail.size };
      main.close(); thumb.close();
      return result;
    }, bytes.toString("base64"));
    if (Math.max(result.width, result.height) > 1920 || Math.max(result.thumbWidth, result.thumbHeight) > 480 || result.imageBytes > 2 * 1024 * 1024) throw new Error("Limites da foto ultrapassados.");
    process.stdout.write(`${path}: ${JSON.stringify(result)}\n`);
  }
} finally { await browser.close(); }
