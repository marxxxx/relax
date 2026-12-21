// Pure layout plan for the alpine mountain refuge (Blockhaus) near SUMMITS[0] — no three, no rnd(), so it imports
// in node (tools/refuge-check.mjs) and computes identically on every device. refuge.js builds the meshes from it.
// Local frame: door on the +z facade, ridge along local x; the group is rotated by RY so the door faces world -x
// (west, toward the trail) and the local +x gable (gableA) faces world +z (south, toward the summit).
import {SUMMITS,SUMMIT_CAIRN_OFF,heightAt,meshHeight} from './world.js';

export const RW=2.4, RD=2.0;            // facade half width (local x), depth half (local z)
export const CH=.3;                      // log course height
export const Y_WALL=2.7, RIDGE=3.6;     // wall top at z=±RD and ridge height above the floor (course-aligned)
export const TAN=(RIDGE-Y_WALL)/RD;     // roof pitch: the plane meets the wall top exactly at the wall line
export const OVH=.5, GABLE_OVH=.45;     // eave / gable overhang
export const BW=.18;                     // gable board width
export const BARGE=.26;                  // barge board along the roof edge, covers the board tops
export const DOOR_W=1.15, DOOR_H=2.1;
export const WIN={w:.8,sill:.9,top:1.8}, GWIN={w:.36,sill:3.0,top:3.3};   // GWIN u aligns with board edges (see WALLS)
// site: offset from SUMMITS[0] — flat enough for the footprint, ~.85 m door step (wooden steps outside),
// walkable approach, facade visible from the trail; verified by tools/refuge-check.mjs
export const SITE={dx:3.0,dz:-3.0};
export const CX=SUMMITS[0][0]+SITE.dx, CZ=SUMMITS[0][1]+SITE.dz;
export const RY=-Math.PI/2;             // local +z (door) -> world -x; local +x -> world +z
export const HX=RD, HZ=RW;              // world footprint half extents after the rotation
export const DOOR={x:CX-HX,z:CZ,dirX:-1,dirZ:0};
// floor: above the highest ground (heightAt and the rendered mesh) under the footprint; like the terrain it
// adapts to the device grid (meshHeight), so the floor never lies under the visible ground on phone or desktop
export const FLOOR=(()=>{let hi=-99;
  for(let x=CX-HX;x<=CX+HX+.01;x+=.4)for(let z=CZ-HZ;z<=CZ+HZ+.01;z+=.4)hi=Math.max(hi,heightAt(x,z),meshHeight(x,z));
  return hi+.06;})();
// local (lx,lz) -> world x,z (three's rotation.y=RY)
export const L2W=(lx,lz)=>[CX+lx*Math.cos(RY)+lz*Math.sin(RY),CZ-lx*Math.sin(RY)+lz*Math.cos(RY)];
// walls in the local frame; axis 'x': runs along local x at z=at (facade/back); axis 'z': along local z at x=at (gables).
// openings: u = centre along the wall axis, w = width, y0/y1 above the floor (course-aligned); door/win flags.
// The log courses cover 0..Y_WALL on every wall; the gable triangle above Y_WALL is vertical boards (gableBoards).
export const WALLS=[
  {id:'facade',axis:'x',at:RD,out:1,openings:[
    {u:0,w:DOOR_W,y0:0,y1:DOOR_H,door:true},
    {u:-1.3,w:WIN.w,y0:WIN.sill,y1:WIN.top,win:true},
    {u:1.3,w:WIN.w,y0:WIN.sill,y1:WIN.top,win:true}]},
  {id:'back',axis:'x',at:-RD,out:-1,openings:[
    {u:1.2,w:WIN.w,y0:WIN.sill,y1:WIN.top,win:true}]},
  {id:'gableA',axis:'z',at:RW,out:1,gable:true,openings:[    // world south gable (faces the summit)
    {u:-1.5,w:WIN.w,y0:WIN.sill,y1:WIN.top,win:true},
    {u:.16,w:GWIN.w,y0:GWIN.sill,y1:GWIN.top,win:true}]},     // u±w/2 = -.02/.34: exact board edges
  {id:'gableB',axis:'z',at:-RW,out:-1,gable:true,openings:[  // world north gable
    {u:1.0,w:WIN.w,y0:WIN.sill,y1:WIN.top,win:true}]},
];
// half width of a wall at height y (the gable triangle above Y_WALL follows the roof plane)
export const wallHalf=(w,y)=>w.gable&&y>Y_WALL?Math.max(0,(RIDGE-y)/TAN):(w.axis==='x'?RW:RD);
// log courses of a wall below the eave: [{y0,y1,segs:[[u0,u1],...]}] — horizontal logs interrupted by the openings they cross
export function courses(w){
  const out=[],n=Math.round(Y_WALL/CH);
  for(let k=0;k<n;k++){
    const y0=k*CH,y1=y0+CH,half=wallHalf(w,y0+CH/2);
    if(half<=.05)continue;
    let segs=[[-half,half]];
    for(const o of w.openings){
      if(y0>=o.y1-1e-9||o.y0>=y1-1e-9)continue;
      const a=o.u-o.w/2,b=o.u+o.w/2,next=[];
      for(const [s0,s1] of segs){
        if(b<=s0+1e-9||a>=s1-1e-9){next.push([s0,s1]);continue;}
        if(a>s0+1e-9)next.push([s0,Math.min(a,s1)]);
        if(b<s1-1e-9)next.push([Math.max(b,s0),s1]);}
      segs=next;}
    segs=segs.filter(([a,b])=>b-a>.02);
    if(segs.length)out.push({y0,y1,segs});}
  return out;
}
// vertical boards filling the gable triangle above Y_WALL up to the roof plane, minus the openings up there:
// [{u0,u1,segs:[[y0,y1],...]}]. Board tops run to the roof height at the board centre +.05 (the small poke and the
// wedge under the roof plane are hidden by the roof itself and the BARGE board along the edge). High openings must
// align with board edges (checked by tools/refuge-check.mjs) so the y-split never cuts a neighbouring board.
export function gableBoards(w){
  const out=[],n=Math.ceil(2*RD/BW);
  for(let i=0;i<n;i++){
    const u0=-RD+i*BW,u1=Math.min(u0+BW,RD),uc=(u0+u1)/2;
    const top=RIDGE-Math.abs(uc)*TAN+.05;
    if(top<=Y_WALL+.02)continue;
    let segs=[[Y_WALL,top]];
    for(const o of w.openings){
      if(o.y0<Y_WALL-1e-9)continue;                     // low openings are cut into the log courses below
      if(o.u+o.w/2<=u0+1e-9||o.u-o.w/2>=u1-1e-9)continue;
      const next=[];
      for(const [a,b] of segs){
        if(o.y1<=a+1e-9||o.y0>=b-1e-9){next.push([a,b]);continue;}
        if(o.y0>a+1e-9)next.push([a,Math.min(o.y0,b)]);
        if(o.y1<b-1e-9)next.push([Math.max(o.y1,a),b]);}
      segs=next;}
    segs=segs.filter(([a,b])=>b-a>.02);
    if(segs.length)out.push({u0,u1,segs});}
  return out;
}
// the summit cairn (props.js), moved off the summit point so it never blocks the refuge door
export const CAIRN={x:SUMMITS[0][0]+SUMMIT_CAIRN_OFF[0][0],z:SUMMITS[0][1]+SUMMIT_CAIRN_OFF[0][1]};
// interior focal points (local): hearth against the gableA wall under the chimney, VR sitting spot near the door
export const FIRE_L={x:RW-.75,z:-.9}, SIT_L={x:.3,z:RD-.9};
export const FIRE=((p)=>({x:p[0],z:p[1]}))(L2W(FIRE_L.x,FIRE_L.z));
export const SIT=((p)=>({x:p[0],z:p[1]}))(L2W(SIT_L.x,SIT_L.z));
// interior obstacles (world x,z,r): hearth ring, table, bench ends — refuge.js pushes them into CIRCLES
export const OBSTACLES=[
  {x:FIRE.x,z:FIRE.z,r:.8},
  ...((p)=>[{x:p[0],z:p[1],r:.45}])(L2W(-1.2,RD-.8)),                                   // table
  ...[[-1.8,-RD+.45],[-.2,-RD+.45]].map(([lx,lz])=>{const p=L2W(lx,lz);return {x:p[0],z:p[1],r:.35};}),  // bench 1 (back wall)
  ...[[-RW+.45,-1.6],[-RW+.45,-.2]].map(([lx,lz])=>{const p=L2W(lx,lz);return {x:p[0],z:p[1],r:.35};}), // bench 2 (gableB wall)
];
