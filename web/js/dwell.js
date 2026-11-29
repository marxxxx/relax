// ---------- gaze dwell: pure state machine for the VR gaze teleport (no THREE, no DOM; checked by tools/dwell-check.mjs) ----------
// dwell(s,on,d,dt) — on: aim is walkable ground, d: unit gaze vector {x,y,z}; true on the frame the dwell completes.
// After a fire (or disarm) it re-arms only once the gaze has moved beyond the cone, so a landing never chain-jumps.
export const DWELL=1.5, COS=Math.cos(4*Math.PI/180);
export const mkDwell=()=>({p:0,a:null,armed:true});
const dot=(u,w)=>u.x*w.x+u.y*w.y+u.z*w.z, cp=d=>({x:d.x,y:d.y,z:d.z});
export function disarm(s){s.p=0;s.armed=false;s.a=null;}
export function dwell(s,on,d,dt){
  if(!s.armed){if(!s.a)s.a=cp(d);else if(dot(d,s.a)<COS){s.armed=true;s.a=null;}s.p=0;return false;}
  if(!on){s.p=0;s.a=null;return false;}
  if(!s.a||dot(d,s.a)<COS){s.a=cp(d);s.p=0;}
  s.p+=dt/DWELL;
  if(s.p>=1){disarm(s);s.a=cp(d);return true;}
  return false;}
