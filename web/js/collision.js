import {smooth} from './util.js';
import {LAKE,SEA,heightAt,meshHeight,riverAt} from './world.js';
import {HX,HZ,GF,UF,STAIR,BALC,stairH} from './house.js';
import {state} from './state.js';
import {ICE_WALK} from './snowpack.js';

// colliders for walking: boxes [minX,maxX,minZ,maxZ,minY?,maxY?] and circles [x,z,r]; a box with a
// y-range only blocks when the player's body [y+.1,y+1.75] overlaps it (so each storey has its own)
export const BOXES=[],CIRCLES=[];
export const WALK_R=735;   // walkable out to the outer ring — the far plain and the pass included
const PR=.28;
BOXES.push([STAIR.x0,STAIR.x1,STAIR.z1-.05,STAIR.z1+.05,0,3]);   // stair railing, ground floor: enter from the west end only
export function blocked(x,z,y=0){
  for(const b of BOXES)if(x>b[0]-PR&&x<b[1]+PR&&z>b[2]-PR&&z<b[3]+PR&&(b[4]===undefined||(y+1.75>b[4]&&y+.1<b[5])))return true;
  for(const c of CIRCLES){const dx=x-c[0],dz=z-c[1],r=c[2]+PR;if(dx*dx+dz*dz<r*r)return true;}
  if(openLake(x,z))return true;
  if(Math.hypot(x,z)>WALK_R)return true;
  if(x<-40&&heightAt(x,z)<SEA+.25)return true;   // the sea
  {const [rd,rw,,rwd]=riverAt(x,z);if(rd<rwd+1&&rw-heightAt(x,z)>.5)return true;}   // deep river water blocks; the shallow ford can be waded
  return false;}
// the lake blocks unless it is frozen over (snowpack.js). On the ice the floor is the water level; past 1.25 r the ice thins out
// (terrain.js fades it the same way) and the floor ramps down to the ground, which east and south of the lake lies below the water level
export const openLake=(x,z)=>state.ice<ICE_WALK&&Math.hypot(x-LAKE.x,z-LAKE.z)<LAKE.r*1.02;
function iceAt(x,z){const d=Math.hypot(x-LAKE.x,z-LAKE.z);return state.ice>=ICE_WALK&&d<LAKE.r*1.45?LAKE.y-1.5*smooth(LAKE.r*1.25,LAKE.r*1.45,d):-99;}
// cliffs and ravine walls are too steep to walk
export function tooSteep(x0,z0,x1,z1,y=0){
  const a=floorAt(x0,z0,y),b=floorAt(x1,z1,y),d=Math.hypot(x1-x0,z1-z0)+1e-6;
  for(const r of ROOMS)if(inRoom(r,x1,z1,.8))return false;   // the step over a room's threshold (the floor may lie ~.75 m above the ground at the door); the wall blocks elsewhere
  if(Math.abs(b-a)>.45)return true;                 // no climbing onto / dropping off a storey
  if(Math.abs(x1)<6.5&&z1>-4.5&&z1<6.5)return false;
  return b-a>d*1.25||a-b>d*1.6;}
export function floorAt(x,z,y=0){
  if(x>STAIR.x0&&x<STAIR.x1&&z>STAIR.z0&&z<STAIR.z1&&(x>STAIR.hx||y<2.3))return stairH(x);
  if(Math.abs(x)<HX&&Math.abs(z)<HZ)return y>1.8?UF:GF;
  if(x>BALC.x0&&x<=BALC.x1&&Math.abs(z)<BALC.hz&&y>2)return UF;
  if(Math.abs(x)<4.6&&z>=HZ&&z<5.2)return .41;
  for(const r of ROOMS)if(inRoom(r,x,z))return r.floorY;
  return Math.max(heightAt(x,z),meshHeight(x,z),iceAt(x,z),Math.abs(x)<HX+.2&&Math.abs(z)<HZ+.2?.3:-99);}
export function isInside(x,z){if(Math.abs(x)<4.2&&Math.abs(z)<2.95)return true;
  for(const r of ROOMS)if(inRoom(r,x,z,-.15))return true;
  return false;}
// inside a room (circle radius r, or rectangle hw/hd in world axes), grown by m
export const inRoom=(r,x,z,m=0)=>r.hw!==undefined
  ?Math.abs(x-r.x)<r.hw+m&&Math.abs(z-r.z)<r.hd+m
  :Math.hypot(x-r.x,z-r.z)<r.r+m;
// ---------- roofed rooms (the open yurt in valley.js, the mountain refuge in refuge.js): a floor, walls with a door gap, a roof ----------
// circle room: a wall ring of small circles; rect room {hw,hd}: axis-aligned wall boxes, the door gap in the wall (dirX,dirZ) points to
// (dirX,dirZ): unit direction from the centre to the door; doorW: width of the opening; roof: height above the floor
// under which rain and snow are hidden (covered)
export const ROOMS=[];
export function addRoom(x,z,r,floorY,dirX,dirZ,doorW,roof,rect){
  const room={x,z,r,floorY,roof};
  if(rect){
    if(dirX&&dirZ)throw new Error('addRoom rect: the door direction must be axis-aligned');
    const [hw,hd]=Array.isArray(rect)?rect:[rect.hw,rect.hd],t=.15,dw=doorW/2;
    room.hw=hw;room.hd=hd;
    const bx=(x0,x1,z0,z1)=>BOXES.push([x+x0,x+x1,z+z0,z+z1]);
    const wallX=sx=>{if(dirX&&Math.sign(dirX)===sx){bx(sx*hw-t,sx*hw+t,-hd-t,-dw);bx(sx*hw-t,sx*hw+t,dw,hd+t);}
      else bx(sx*hw-t,sx*hw+t,-hd-t,hd+t);};
    const wallZ=sz=>{if(dirZ&&Math.sign(dirZ)===sz){bx(-hw-t,-dw,sz*hd-t,sz*hd+t);bx(dw,hw+t,sz*hd-t,sz*hd+t);}
      else bx(-hw-t,hw+t,sz*hd-t,sz*hd+t);};
    wallX(-1);wallX(1);wallZ(-1);wallZ(1);}
  else{const cr=.12,n=Math.ceil(6.283*r/.35);
    for(let i=0;i<n;i++){const a=i/n*6.283,c=Math.cos(a),s=Math.sin(a);
      if(c>0&&Math.abs(r*s)<doorW/2+cr)continue;                                     // the doorway
      CIRCLES.push([x+r*(c*dirX-s*dirZ),z+r*(c*dirZ+s*dirX),cr]);}}
  ROOMS.push(room);return room;}
// rain drops / snow flakes at (x,y,z) are hidden: under the cabin roof or a room's roof
export function covered(x,y,z){
  if(y<5.4&&Math.abs(x)<4.3&&z>-3.6&&z<4.8)return true;
  for(const r of ROOMS)if(y<r.floorY+r.roof&&inRoom(r,x,z))return true;
  return false;}
