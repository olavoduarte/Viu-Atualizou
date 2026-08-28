import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { chromium } from "playwright-core";

const url = process.env.VISUAL_CHECK_URL ?? "http://127.0.0.1:5173";
const outputDirectory = process.env.VISUAL_OUTPUT ?? ".artifacts";
const executablePath =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const viewports = [
  { name: "mobile-small", width: 320, height: 720 },
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 1000 },
];
const routes = [
  "/",
  "/atualizar",
  "/historico",
  "/ranking",
  "/membros",
  "/membros/olavo-piloto-groto",
];

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch({ executablePath, headless: true });

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport });
    const consoleErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    for (const route of routes) {
      consoleErrors.length = 0;
      await page.goto(new URL(route, url).href, { waitUntil: "networkidle" });
      const metrics = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        title: document.title,
        visibleNavItems: [...document.querySelectorAll('nav[aria-label="Navegação principal"] a')]
          .filter((item) => item.getClientRects().length > 0).length,
      }));

      if (metrics.documentWidth > metrics.viewportWidth || metrics.bodyWidth > metrics.viewportWidth) {
        await page.screenshot({
          path: join(outputDirectory, `failure-${viewport.name}-${route.replaceAll("/", "-") || "home"}.png`),
          fullPage: true,
        });
        throw new Error(
          `${viewport.name} ${route}: overflow horizontal (${metrics.documentWidth}px em viewport de ${metrics.viewportWidth}px).`,
        );
      }
      if (metrics.title !== "Viu? Atualizou.") {
        throw new Error(`${viewport.name} ${route}: título inesperado: ${metrics.title}`);
      }
      if (metrics.visibleNavItems !== 5) {
        throw new Error(`${viewport.name} ${route}: navegação possui ${metrics.visibleNavItems} itens visíveis, esperado 5.`);
      }
      if (consoleErrors.length) {
        throw new Error(`${viewport.name} ${route}: erros no console: ${consoleErrors.join(" | ")}`);
      }

      if (route === "/") {
        await page.screenshot({
          path: join(outputDirectory, `${viewport.name}.png`),
          fullPage: false,
        });
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log("Visual check passed for 320px, mobile, tablet and desktop viewports.");
