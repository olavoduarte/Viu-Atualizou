import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",headless:true});
await mkdir(".artifacts/login",{recursive:true});
try {
 for(const [width,height] of [[320,667],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1440,900],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height}});
  await page.route("**/*.supabase.co/**",route=>route.fulfill({status:400,contentType:"application/json",body:JSON.stringify({message:"Credenciais de teste inválidas",error_description:"Credenciais de teste inválidas"})}));
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto("http://127.0.0.1:5174/login");await page.getByRole("heading",{name:"Boas-vindas"}).waitFor();await page.waitForTimeout(900);
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error("overflow "+width);
  if(width>=768&&await page.locator(".no-gl").count())throw Error("shader não compilou");
  if(await page.locator(".login-brand strong").innerText()!=="Viu Atualizou")throw Error("marca");
  if(!await page.getByText("100% atualizado igual Bomba Patch",{exact:true}).isVisible())throw Error("subtítulo");
  if(width>=1280){for(const name of ["Vandrei Ribeiro","Kim Jam Young"])if(!await page.getByText(name,{exact:true}).isVisible())throw Error("depoimento "+name);}
  await page.locator("#login-email").fill("fixture@example.test");await page.locator("#login-password").fill("fixture-password");
  await page.getByRole("button",{name:"Mostrar senha",exact:true}).click();
  if(await page.locator("#login-password").getAttribute("type")!=="text")throw Error("mostrar senha");
  await page.getByRole("button",{name:"Entrar",exact:true}).click();await page.getByRole("alert").waitFor();
  if(errors.length)throw Error(errors.join("\n"));
  await page.screenshot({path:`.artifacts/login/${width}.png`,fullPage:true});
  console.log(`Login ${width}x${height}: layout, shader e erro simulado de Auth tratados OK`);
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==="webgl2"?null:original.call(this,kind,...args);};});
 await page.goto("http://127.0.0.1:5174/login");await page.locator(".no-gl").waitFor();
 await page.screenshot({path:".artifacts/login/fallback.png"});console.log("Fallback sem WebGL2 e movimento reduzido OK");
}finally{await browser.close();}
