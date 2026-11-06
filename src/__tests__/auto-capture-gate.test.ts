import { expect,it } from "vitest";
import { advanceAutoCapture } from "../facial/autoCaptureGate";
it("exige um rosto centralizado estável por 900ms e reinicia ao mover",()=>{
 const point={x:.5,y:.5};
 const first=advanceAutoCapture(null,100,1,true,point);
 expect(first.ready).toBe(false);
 expect(advanceAutoCapture(first.stable,999,1,true,point).ready).toBe(false);
 expect(advanceAutoCapture(first.stable,1000,1,true,point).ready).toBe(true);
 expect(advanceAutoCapture(first.stable,1000,1,true,{x:.6,y:.5}).ready).toBe(false);
 for(const [count,centered] of [[0,true],[2,true],[1,false]] as const)expect(advanceAutoCapture(first.stable,1000,count,centered,point)).toEqual({stable:null,ready:false});
});
