import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { chromium } from "playwright-core";

const url = process.env.VISUAL_CHECK_URL ?? "http://localhost:5173";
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
const routes = ["/login", "/"];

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
      await page.waitForURL(/\/login(?:\?|$)/);
      const metrics = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        title: document.title,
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
      if (metrics.title !== "Viu Atualizou") {
        throw new Error(`${viewport.name} ${route}: título inesperado: ${metrics.title}`);
      }
      const email = page.getByLabel("Email");
      const password = page.locator("#login-password");
      const submit = page.getByRole("button", { name: "Entrar", exact: true });
      if (!(await email.isVisible()) || !(await password.isVisible()) || !(await submit.isVisible())) {
        throw new Error(`${viewport.name} ${route}: formulário de login não está completamente visível.`);
      }
      if (consoleErrors.length) {
        throw new Error(`${viewport.name} ${route}: erros no console: ${consoleErrors.join(" | ")}`);
      }

      if (route === "/login") {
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
