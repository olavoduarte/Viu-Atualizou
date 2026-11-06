export type StableFace = { since:number;x:number;y:number };
export function advanceAutoCapture(previous:StableFace|null, now:number, faceCount:number, centered:boolean, point:{x:number;y:number}|undefined): {stable:StableFace|null;ready:boolean} {
  if(faceCount!==1||!centered||!point)return {stable:null,ready:false};
  if(!previous||Math.hypot(point.x-previous.x,point.y-previous.y)>.018)return {stable:{since:now,...point},ready:false};
  return {stable:previous,ready:now-previous.since>=900};
}
