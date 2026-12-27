// ---------- horses and sheep in the yurt valley: pure rules (no THREE, no DOM, no rnd(); checked by tests/herds.test.mjs) ----------
// Where they may be, how they are placed, how fast the land animals are, and when a herd costs anything at all.
import {hash} from './util.js';
import {CAMPXZ,riverAt,heightAt} from './world.js';

const [CX,CZ]=CAMPXZ;
export const SEE=250;                    // m from the camera: beyond it neither drawn nor animated (the mountains hide the camp from the clearing and the summits; it comes into view at the pass, ~170 m)
export const CAMP_R=170,VALLEY_R0=330;   // the valley: around the camp, below the pass (distance to the world's origin)
// home = centre of the herd, r = its radius, gap = room between two animals, n = count with the slider at 100 %,
// reach = room kept to yurts, trees and posts: more than the head sticks out ahead of the pivot, or a rider's eye would end up inside them
export const HERDS={
  horse:{home:[470,-36],r:18,gap:4,reach:1.5,n:10,nMobile:6},
  sheep:{home:[432,54],r:14,gap:2.5,reach:.8,n:20,nMobile:12}};
// m/s: walk / run when ridden, wander / flee on their own; shy = distance at which a walker scares them
export const GAIT={
  fox:{walk:1.6,run:5,wander:1.15,flee:4.4,shy:6},
  deer:{walk:1.9,run:5,wander:1.15,flee:4.4,shy:8},
  horse:{walk:2.2,run:9,wander:1,flee:6.5,shy:7},
  sheep:{walk:1.3,run:3.2,wander:.7,flee:3,shy:6}};

export const inValley=(x,z)=>Math.hypot(x-CX,z-CZ)<=CAMP_R&&Math.hypot(x,z)>=VALLEY_R0;
export const valleyCircles=circles=>circles.filter(c=>Math.hypot(c[0]-CX,c[1]-CZ)<=CAMP_R+10);
export function stockOK(x,z,circles,rooms,reach=.8){
  if(!inValley(x,z))return false;
  for(const c of circles){const dx=x-c[0],dz=z-c[1],r=c[2]+reach;if(dx*dx+dz*dz<r*r)return false;}   // yurts, trees, posts
  const m=reach+.2;for(const r of rooms)if(r.hw!==undefined?Math.abs(x-r.x)<r.hw+m&&Math.abs(z-r.z)<r.hd+m:Math.hypot(x-r.x,z-r.z)<r.r+m)return false;   // not through the open yurt's door
  const [rd,rl,,rw]=riverAt(x,z);if(rd<rw+1&&rl-heightAt(x,z)>.5)return false;   // deep water, as for walkers (collision.js); the ford is fine
  return Math.hypot(heightAt(x+1,z)-heightAt(x-1,z),heightAt(x,z+1)-heightAt(x,z-1))<=1.2;}   // gradient up to .6
// up to n free spots around the home, at least gap apart; by hash, so the same on every load
export function placeHerd(h,n,ok){const P=[];
  for(let i=0;i<4000&&P.length<n;i++){const a=hash(i,h.home[0])*6.283,d=Math.sqrt(hash(i,h.home[1]+.5))*h.r,x=h.home[0]+Math.cos(a)*d,z=h.home[1]+Math.sin(a)*d;
    if(P.every(p=>Math.hypot(x-p[0],z-p[1])>=h.gap)&&ok(x,z))P.push([x,z]);}
  return P;}
export const shownOf=(f,n)=>f<=0?0:Math.max(1,Math.round(f*n));
export const awake=(a,rider,cx,cz)=>a===rider||Math.hypot(a.x-cx,a.z-cz)<=SEE;
