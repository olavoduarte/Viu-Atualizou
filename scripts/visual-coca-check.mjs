// Read-only layout checks with isolated fixture data; no production mutations.
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
const output = join(tmpdir(), "viu-coca-visual");
await mkdir(output, { recursive: true });
const userId = "11111111-1111-4111-8111-111111111111";
const members = ["Olavo Nome Muito Comprido Para Teste", "Enzo", "Julliano", "Vinicim"].map((nome, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, auth_user_id: i === 0 ? userId : null, nome, email: "fixture@example.test", foto: null, role: i === 0 ? "admin" : "member", is_active: true, created_at: "2026-01-01T00:00:00Z" }));
const order = members.map((m, position) => ({ memberId: m.id, name: m.nome, photo: null, position, isCurrent: position === 0 }));
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const dashboard = { current: { memberId: members[0].id, name: members[0].nome, photo: null }, next: { memberId: members[1].id, name: members[1].nome, photo: null }, order, payments: [], schedule: [{ id: "fixture-schedule", scheduledFor: today, note: "", memberId: members[0].id, memberName: members[0].nome, memberPhoto: null, past: false }], today, currentPosition: 0 };
let cocaWrites = 0;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(({ userId }) => {
    const payload = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }));
    localStorage.setItem("viu-atualizou:auth-session", JSON.stringify({ access_token: `e30.${payload}.signature`, refresh_token: "fixture", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: userId, email: "fixture@example.test", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "2026-01-01T00:00:00Z" } }));
  }, { userId });
  await context.route("**/*.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    let body = null;
    if (url.pathname.endsWith("/rpc/execute_coca_verified_operation")) cocaWrites += 1;
    if (url.pathname.endsWith("/rpc/admin_update_member_photo")) { const payload = route.request().postDataJSON(); const target = members.find((item) => item.id === payload.p_target_member_id); if (target) target.foto = payload.p_foto; body = {}; }
    else if (url.pathname.endsWith("/rpc/get_coca_dashboard")) body = dashboard;
    else if (url.pathname.endsWith("/auth/v1/user")) body = { id: userId, email: "fixture@example.test", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "2026-01-01T00:00:00Z" };
    else if (url.pathname.endsWith("/members")) body = route.request().headers().accept?.includes("application/vnd.pgrst.object") ? members[0] : url.searchParams.has("auth_user_id") ? [members[0]] : members;
    else if (url.pathname.endsWith("/updates") || url.pathname.endsWith("/warnings")) body = [];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  const page = await context.newPage();
  let finishDashboard;
  const dashboardGate=new Promise(resolve=>{finishDashboard=resolve;});
  await page.route("**/rest/v1/rpc/get_coca_dashboard",async route=>{
    await dashboardGate;
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(dashboard)});
  });
  await page.goto("http://127.0.0.1:5174/coca");
  await page.getByText("Carregando a Coca da Vez...",{exact:true}).waitFor();
  if(await page.locator("footer").isVisible())throw Error("Footer visível durante carregamento da Coca");
  finishDashboard();
  await page.getByText("Ordem do rodízio",{exact:true}).waitFor();
  if(!await page.locator("footer").isVisible())throw Error("Footer ausente após carregar");
  await page.unroute("**/rest/v1/rpc/get_coca_dashboard");
  console.log("Footer oculto durante carregamento e restaurado após resposta OK");
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto("http://127.0.0.1:5174/membros");
    await page.getByRole("heading",{name:"Membros",exact:true}).waitFor();
    const alignment=await page.evaluate(()=>{
      const scroll=document.querySelector("#app-scroll");scroll.scrollTop=scroll.scrollHeight;
      return {footer:document.querySelector("footer").getBoundingClientRect().bottom,bottom:scroll.getBoundingClientRect().bottom-padding()};
      function padding(){return parseFloat(getComputedStyle(scroll).paddingBottom);}
    });
    if(Math.abs(alignment.footer-alignment.bottom)>2)throw Error("Footer de Membros fora do final "+JSON.stringify(alignment));
  }
  console.log("Footer de Membros alinhado ao final no mobile e desktop OK");
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 800 });
    await page.goto("http://127.0.0.1:5174/coca");
    try { await page.getByText("Ordem do rodízio", { exact: true }).waitFor({ timeout: 15000 }); }
    catch (error) { console.log("Página:", page.url(), (await page.locator("body").innerText()).slice(0, 500)); throw error; }
    const metrics = await page.evaluate(() => {
      const root = document.getElementById("app-scroll");
      const header = document.querySelector("header");
      const nav = [...document.querySelectorAll("nav[aria-label='Navegação principal']")].find((item) => item.getBoundingClientRect().height > 0);
      const before = { top: header?.getBoundingClientRect().top, bottom: nav?.getBoundingClientRect().bottom };
      root?.scrollTo(0, root.scrollHeight);
      return { scrollWidth: document.documentElement.scrollWidth, contentWidth: root?.scrollWidth, offenders: [...(root?.querySelectorAll("*") ?? [])].filter((el) => el.getBoundingClientRect().right > innerWidth + 1).slice(0, 8).map((el) => ({ tag: el.tagName, class: el.className, width: el.getBoundingClientRect().width })), before, after: { top: header?.getBoundingClientRect().top, bottom: nav?.getBoundingClientRect().bottom } };
    });
    if (metrics.scrollWidth > width || (metrics.contentWidth ?? 0) > width) throw new Error(`Transbordamento em ${width}px: ${JSON.stringify(metrics)}`);
    if (metrics.before.top !== metrics.after.top || metrics.before.bottom !== metrics.after.bottom) throw new Error(`Navegação instável em ${width}px`);
    await page.screenshot({ path: join(output, `coca-${width}.png`) });
    for(const theme of ["light","dark"]){
      await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
      const appearance=await page.evaluate(()=>{
        const scroll=document.querySelector("#app-scroll"),nav=document.querySelector(".mobile-floating-nav"),surface=document.querySelector(".mobile-floating-nav__surface");
        const style=getComputedStyle(surface);
        return {background:getComputedStyle(document.querySelector(".app-shell")).backgroundColor,card:getComputedStyle(document.querySelector("main div.bg-white")).backgroundColor,navVisible:nav.getBoundingClientRect().height>0,scrollBottom:scroll.getBoundingClientRect().bottom,navTop:nav.getBoundingClientRect().top,padding:parseFloat(getComputedStyle(scroll).paddingBottom),navHeight:nav.getBoundingClientRect().height,surface:style.backgroundColor,blur:style.backdropFilter};
      });
      if(theme==="dark"&&(appearance.background!=="rgb(9, 9, 11)"||appearance.card!=="rgb(24, 24, 27)"))throw Error("Paleta dark "+JSON.stringify(appearance));
      if(appearance.navVisible&&(appearance.scrollBottom<=appearance.navTop||appearance.padding<appearance.navHeight||!appearance.surface.startsWith("rgba")||!appearance.blur.includes("18px")))throw Error("Dock sem transparência/compensação "+JSON.stringify(appearance));
      await page.screenshot({path:join(output,`coca-${width}-${theme}.png`)});
    }
    await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
    console.log(`${width}px OK`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:5174/coca");
  await page.getByRole("button", { name: /visita agendada/ }).first().click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remover marcação" }).click();
  await page.getByRole("dialog", { name: "Confirmar identidade" }).waitFor();
  await page.getByRole("dialog", { name: "Confirmar identidade" }).getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Selecionar dias" }).click();
  await page.getByRole("button", { name: /sem agendamento/ }).last().click();
  await page.getByRole("button", { name: "Agendar em lote" }).click();
  await page.getByRole("dialog", { name: /Agendar/ }).getByRole("button", { name: "Confirmar com facial" }).click();
  await page.getByRole("dialog", { name: "Confirmar identidade" }).waitFor();
  await page.getByRole("dialog", { name: "Confirmar identidade" }).getByRole("button", { name: "Cancelar" }).click();
  if (cocaWrites !== 0) throw new Error("Uma operação foi enviada sem confirmação facial.");
  await page.getByRole("dialog", { name: /Agendar/ }).getByRole("button", { name: "Cancelar" }).click();
  console.log("Agendamento e remoção exigem confirmação facial OK");
  for (const [name, path] of [["Início", "/"], ["Atualizar", "/atualizar"], ["Histórico", "/historico"], ["Ranking", "/ranking"], ["Membros", "/membros"], ["Coca da Vez", "/coca"]]) {
    await page.locator("nav[aria-label='Navegação principal']").last().getByRole("link", { name, exact: true }).click();
    await page.waitForURL((url) => url.pathname === path);
    const scrollTop = await page.locator("#app-scroll").evaluate((el) => el.scrollTop);
    if (scrollTop !== 0) throw new Error(`A navegação para ${path} não voltou ao início.`);
  }
  console.log("Navegação e retorno ao início OK");
  const stamp=new Date().toISOString();
  await page.route("**/rest/v1/updates?**",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify([{id:"update-test",member_id:members[0].id,tipo:"Aula",aula:"Aula de teste",sala:"101",local:"Campus",descricao:"Atualização de teste",data_hora:stamp,created_at:stamp}])}));
  await page.route("**/rest/v1/warnings?**",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify([{id:"warning-test",member_id:members[0].id,applied_by:members[0].id,motivo:"Advertência de teste",data_hora:stamp,created_at:stamp}])}));
  await page.goto("http://127.0.0.1:5174/");
  await page.getByText("Atualizado",{exact:true}).waitFor();
  for(const theme of ["light","dark"]){
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    await page.waitForTimeout(350);
    const badge=await page.getByText("Atualizado",{exact:true}).evaluate(el=>({background:getComputedStyle(el).backgroundColor,classes:el.className}));
    if(!badge.classes.includes("bg-emerald-50")||(theme==="dark"&&badge.background!=="rgb(25, 56, 47)"))throw Error("Badge Atualizado incorreto "+JSON.stringify(badge));
    const warning=page.getByText("1 ADV",{exact:true}).first();
    await warning.waitFor();
    if(!await warning.evaluate(el=>el.classList.contains("bg-red-50")&&el.classList.contains("text-red-700")))throw Error("Advertência sem vermelho");
    await page.screenshot({path:join(output,`status-warning-${theme}.png`)});
  }
  await page.unroute("**/rest/v1/updates?**");await page.unroute("**/rest/v1/warnings?**");
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  console.log("Atualizado com verde legível e advertências vermelhas nos dois temas OK");
  await page.goto("http://127.0.0.1:5174/atualizar");
  await page.getByText("Publicada por",{exact:true}).waitFor();
  for(const theme of ["light","dark"]){
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    await page.waitForTimeout(350);
    const ratios=await page.getByText("Usuário conectado",{exact:true}).evaluate(label=>{
      const panel=label.parentElement.parentElement;
      const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d");
      const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
      const base=rgb(getComputedStyle(panel.closest(".bg-white")).backgroundColor);
      ctx.fillStyle=getComputedStyle(panel.closest(".bg-white")).backgroundColor;ctx.fillRect(0,0,1,1);
      ctx.fillStyle=getComputedStyle(panel).backgroundColor;ctx.fillRect(0,0,1,1);const background=[...ctx.getImageData(0,0,1,1).data];
      const luminance=channels=>channels.slice(0,3).map(value=>{value/=255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
      const contrast=color=>{const a=luminance(rgb(color)),b=luminance(background);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
      return {label:contrast(getComputedStyle(label).color),name:contrast(getComputedStyle(label.previousElementSibling).color),background,base};
    });
    if(ratios.label<4.5||ratios.name<4.5)throw Error("Contraste insuficiente "+theme+" "+JSON.stringify(ratios));
    await page.screenshot({path:join(output,`update-contrast-${theme}.png`)});
    console.log(`Publicada por (${theme}): contraste nome ${ratios.name.toFixed(2)}:1, legenda ${ratios.label.toFixed(2)}:1 OK`);
  }
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await page.goto(`http://127.0.0.1:5174/membros/${members[0].id}`);
  await page.getByRole("button", { name: "Adicionar foto" }).waitFor();
  for (const [width, height] of [[200, 400], [400, 200], [300, 300]]) {
    const png = await page.evaluate(({ width, height }) => { const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; const ctx = canvas.getContext("2d"); ctx.fillStyle = "#287a55"; ctx.fillRect(0, 0, width, height); return canvas.toDataURL("image/png").split(",")[1]; }, { width, height });
    await page.locator('input[type="file"]').setInputFiles({ name: "teste.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await page.getByRole("dialog", { name: "Editar foto de perfil" }).waitFor();
    await page.getByLabel("Zoom").fill("1.5");
    await page.getByLabel("Rotação").fill("30");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await page.getByRole("dialog", { name: "Editar foto de perfil" }).waitFor({ state: "hidden" });
    console.log(`Editor ${width}x${height} OK`);
  }
  const processing = await page.evaluate(async () => {
    const { cropProfilePhoto, validateProfilePhoto, MAX_PROFILE_DATA_BYTES } = await import("/src/utils/image.ts");
    const canvas = document.createElement("canvas"); canvas.width = 1800; canvas.height = 1200;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#ee8833"; ctx.fillRect(0, 0, 900, 1200); ctx.fillStyle = "#117744"; ctx.fillRect(900, 0, 900, 1200);
    const source = canvas.toDataURL("image/png");
    const result = await cropProfilePhoto(source, { x: 300, y: 0, width: 1200, height: 1200 }, 0);
    const image = new Image(); image.src = result; await image.decode();
    const rotated = await cropProfilePhoto(source, { x: 0, y: 300, width: 1200, height: 1200 }, 90);
    const rotatedImage = new Image(); rotatedImage.src = rotated; await rotatedImage.decode();
    const small = document.createElement("canvas"); small.width = 80; small.height = 80;
    const smallResult = await cropProfilePhoto(small.toDataURL("image/png"), { x: 0, y: 0, width: 80, height: 80 }, 0);
    const smallImage = new Image(); smallImage.src = smallResult; await smallImage.decode();
    let rejectsLarge = false; try { validateProfilePhoto(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.jpg", { type: "image/jpeg" })); } catch { rejectsLarge = true; }
    return { width: image.width, height: image.height, rotated: rotatedImage.width, small: smallImage.width, bytes: new TextEncoder().encode(result).length, limit: MAX_PROFILE_DATA_BYTES, rejectsLarge };
  });
  if (processing.width !== 512 || processing.height !== 512 || processing.rotated !== 512 || processing.small !== 80 || processing.bytes > processing.limit || !processing.rejectsLarge) throw new Error(`Processamento de foto inválido: ${JSON.stringify(processing)}`);
  console.log("Recorte e limite de foto OK");
  await page.goto("http://127.0.0.1:5174/membros");
  await page.getByRole("button", { name: "Foto", exact: true }).first().click();
  const photoData = await page.evaluate(() => { const canvas = document.createElement("canvas"); canvas.width = 150; canvas.height = 150; const ctx = canvas.getContext("2d"); ctx.fillStyle = "#cc3311"; ctx.fillRect(0, 0, 150, 150); return canvas.toDataURL("image/png").split(",")[1]; });
  await page.locator('input[type="file"]').setInputFiles({ name: "teste.png", mimeType: "image/png", buffer: Buffer.from(photoData, "base64") });
  await page.getByRole("dialog", { name: "Editar foto de perfil" }).waitFor();
  await page.getByRole("button", { name: "Salvar foto" }).click();
  try { await page.getByRole("dialog", { name: "Editar foto de perfil" }).waitFor({ state: "hidden", timeout: 5000 }); }
  catch (error) { console.log("Editor:", await page.getByRole("dialog", { name: "Editar foto de perfil" }).innerText()); throw error; }
  await page.locator("header img").waitFor();
  await page.goto("http://127.0.0.1:5174/minha-conta");
  await page.locator('main img[src^="data:image/jpeg"]').first().waitFor();
  await page.goto("http://127.0.0.1:5174/coca");
  await page.locator('main img[src^="data:image/jpeg"]').first().waitFor();
  console.log("Foto editada propagada no fluxo administrativo simulado OK");
  members[0].theme_preference = "dark";
  await page.evaluate(() => localStorage.setItem("viu-atualizou:theme", "dark"));
  await page.goto("http://127.0.0.1:5174/coca");
  await page.getByText("Ordem do rodízio", { exact: true }).waitFor();
  if (await page.locator("html").getAttribute("data-theme") !== "dark") throw new Error("O tema escuro não foi aplicado.");
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(output, "coca-dark-inspect.png") });
  console.log("Tema escuro carregado para inspeção");
  await context.close();
} finally { await browser.close(); }
