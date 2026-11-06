// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CameraCapture } from "../components/facial/CameraCapture";
vi.mock("@mediapipe/tasks-vision",()=>({FilesetResolver:{forVisionTasks:vi.fn(async()=>({}))},FaceLandmarker:{createFromOptions:vi.fn(async()=>({}))}}));
let root:Root|undefined;
beforeEach(()=>{vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(null);});
afterEach(async()=>{await act(async()=>root?.unmount());vi.restoreAllMocks();});
async function mount(autoCapture=false){
 const host=document.createElement("div");document.body.append(host);root=createRoot(host);
 await act(async()=>root!.render(<CameraCapture autoCapture={autoCapture} onCapture={vi.fn()}/>));return host;
}
describe("câmera automática",()=>{
 it("preserva ativação manual por padrão",async()=>{
  const camera=vi.fn();Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:camera}});
  const host=await mount();expect(camera).not.toHaveBeenCalled();expect(host.textContent).toContain("Ativar câmera");
 });
 it("inicia uma vez e apresenta permissão negada sem repetir",async()=>{
  Object.defineProperty(window,"isSecureContext",{configurable:true,value:true});
  const camera=vi.fn().mockRejectedValue(new DOMException("Denied","NotAllowedError"));
  Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:camera}});
  const host=await mount(true);expect(camera).toHaveBeenCalledTimes(1);expect(host.textContent).toContain("Verifique a permissão");expect(host.textContent).not.toContain("Ativar câmera");
 });
 it("encerra stream que chega após cancelamento",async()=>{
  Object.defineProperty(window,"isSecureContext",{configurable:true,value:true});
  let resolve!:(stream:MediaStream)=>void;
  Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:()=>new Promise<MediaStream>(r=>{resolve=r;})}});
  await mount(true);await act(async()=>root!.unmount());root=undefined;
  const stop=vi.fn();await act(async()=>resolve({getTracks:()=>[{stop}]} as unknown as MediaStream));expect(stop).toHaveBeenCalledOnce();
 });
});
