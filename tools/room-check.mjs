// Roofed rooms (collision.js ROOMS / addRoom, e.g. the open yurt in valley.js): a wall ring with a door gap you can walk through,
// the floor level inside, indoor detection and the rain/snow cover under the roof.
// Usage: node tools/room-check.mjs
import path from 'node:path';
import url from 'node:url';
import {registerHooks} from 'node:module';

globalThis.matchMedia=()=>({matches:false});
globalThis.innerWidth=1200;globalThis.innerHeight=800;
const STUB='export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}\nexport const ColorManagement={enabled:true};';
registerHooks({resolve:(s,c,next)=>s==='three'?{url:'data:text/javascript,'+encodeURIComponent(STUB),shortCircuit:true}:next(s,c)});
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const imp=f=>import(url.pathToFileURL(path.join(root,f)).href);
const W=await imp('web/js/world.js'),C=await imp('web/js/collision.js');

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
ok(typeof C.addRoom==='function'&&Array.isArray(C.ROOMS)&&typeof C.covered==='function','collision.js exports ROOMS, addRoom, covered');
if(fails){console.log(`${fails} FAILURES`);process.exit(1);}

// a room of radius 3 on the yurt plain, door facing +z, 1 m wide, roof 4.6 m above the floor; the floor lies just above the highest
// ground inside, like the yurt's felt floor (valley.js)
const X=490,Z=40,R=3,DW=1,ROOF=4.6;
let FY=-99;for(let dx=-R;dx<=R;dx+=.5)for(let dz=-R;dz<=R;dz+=.5)if(dx*dx+dz*dz<=R*R)FY=Math.max(FY,W.heightAt(X+dx,Z+dz),W.meshHeight(X+dx,Z+dz));FY+=.04;
const room=C.addRoom(X,Z,R,FY,0,1,DW,ROOF);
ok(C.ROOMS.includes(room),'addRoom registers the room');
ok(C.isInside(X,Z)&&!C.isInside(X,Z+3.5),'isInside: true at the centre, false outside the wall');
ok(C.isInside(0,0),'isInside: the cabin still counts');
ok(C.floorAt(X,Z+1)===FY&&C.floorAt(X+1.5,Z)===FY,'floorAt inside = the room floor');
// through the door: from just outside the wall to the centre and on to the back half, never blocked, never too steep
{let bad=null;for(let z=Z+3.8;z>=Z-1&&!bad;z-=.05){if(C.blocked(X,z,FY))bad=['blocked',z];else if(C.tooSteep(X,z,X,z-.05,FY))bad=['too steep',z];}
  ok(!bad,`walk in through the door${bad?` — ${bad[0]} at z=${bad[1].toFixed(2)}`:''}`);}
{let bad=null;for(let z=Z-1;z<=Z+3.8&&!bad;z+=.05)if(C.tooSteep(X,z,X,z+.05,FY))bad=z;
  ok(bad===null,`walk out through the door, not refused as too steep${bad!==null?` at z=${bad.toFixed(2)}`:''}`);}
// the wall: every radial line outside the door arc is blocked somewhere between r 3.6 and 2.4
{const half=Math.asin(Math.min(1,(DW/2+.3)/R));const open=[];
  for(let d=0;d<360;d++){const a=d/180*Math.PI,dx=Math.sin(a),dz=Math.cos(a);if(Math.abs(Math.atan2(dx,dz))<half)continue;   // door arc around +z
    let blk=false;for(let r=3.6;r>=2.4&&!blk;r-=.03)blk=C.blocked(X+dx*r,Z+dz*r,FY);if(!blk)open.push(d);}
  ok(!open.length,`the wall blocks all the way round except the door${open.length?` — open at ${open.slice(0,8)}°`:''}`);}
// rain and snow: hidden under the roof, not above it, not outside the wall
ok(C.covered(X,FY+3,Z),'covered under the roof');
ok(!C.covered(X,FY+5.3,Z),'not covered above the roof');
ok(!C.covered(X+3.6,FY+1,Z),'not covered outside the wall');
ok(C.covered(0,3,0)&&!C.covered(0,6,0),'the cabin roof still covers (below 5.4 m only)');

// a raised floor (the yurt may stand on uneven ground: its felt floor lies on the highest ground inside, up to ~.75 m above the
// ground at the door): the door crossing is still walkable both ways, the wall still blocks
{const X2=500,Z2=60,G=W.heightAt(X2,Z2+3.4),FY2=Math.max(W.heightAt(X2,Z2),G)+.7;C.addRoom(X2,Z2,R,FY2,0,1,DW,ROOF);
  let bad=null;for(let z=Z2+3.9;z>=Z2+1&&bad===null;z-=.05)if(C.tooSteep(X2,z,X2,z-.05,FY2))bad=z;
  ok(bad===null,`raised floor (+${(FY2-G).toFixed(2)} m): step in through the door${bad!==null?` — too steep at z=${(bad-Z2).toFixed(2)}`:''}`);
  bad=null;for(let z=Z2+1;z<=Z2+3.9&&bad===null;z+=.05)if(C.tooSteep(X2,z,X2,z+.05,FY2))bad=z;
  ok(bad===null,`raised floor: step out through the door${bad!==null?` — too steep at z=${(bad-Z2).toFixed(2)}`:''}`);
  let blk=false;for(let r=3.6;r>=2.4&&!blk;r-=.03)blk=C.blocked(X2,Z2-r,FY2);
  ok(blk,'raised floor: the back wall still blocks');}

// ---------- the yurt camp: yurts don't overlap (the open one's neighbour poked into its interior) ----------
// the real candidate positions drawn by valley.js (desktop and phone world); spaceYurts keeps the first (the open yurt) and moves
// a later one that comes closer than YURT_GAP to an earlier one around the camp centre, staying off the river and the path
{ok(typeof W.spaceYurts==='function'&&W.YURT_GAP>=7.4+1,'world.js exports spaceYurts and YURT_GAP (≥ two eaves + a gap)');
  if(typeof W.spaceYurts==='function'){
    const worlds={desktop:[[462.59,6.39],[476.54,23.59],[462.13,33.85],[457.82,25.14],[450.15,9.9],[465.47,31.75]],
      phone:[[481.5,22.66],[468,3.41],[460.72,27.55],[463.06,34.18],[485.01,21.14],[454.37,29.03]]};
    const [cx,cz]=W.CAMPXZ;
    for(const [name,P] of Object.entries(worlds)){const Q=W.spaceYurts(P.map(p=>[...p]));
      let minD=1e9;for(let i=0;i<Q.length;i++)for(let j=i+1;j<Q.length;j++)minD=Math.min(minD,Math.hypot(Q[i][0]-Q[j][0],Q[i][1]-Q[j][1]));
      ok(Q.length===P.length&&minD>=W.YURT_GAP-1e-9,`${name}: all ${Q.length} yurts at least ${W.YURT_GAP} m apart (closest ${minD.toFixed(2)})`);
      ok(Q[0][0]===P[0][0]&&Q[0][1]===P[0][1],`${name}: the open yurt stays where it is`);
      ok(Q.every((q,i)=>Math.abs(Math.hypot(q[0]-cx,q[1]-cz)-Math.hypot(P[i][0]-cx,P[i][1]-cz))<1e-6&&W.riverDist(q[0],q[1])>=24&&W.pathDist(q[0],q[1])>=5.5),
        `${name}: moved yurts keep their distance to the camp centre, off the river and the path`);
      const moved=Q.map((q,i)=>q[0]!==P[i][0]||q[1]!==P[i][1]),clash=P.map((p,i)=>P.slice(0,i).some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<W.YURT_GAP));
      ok(moved.every((m,i)=>m===clash[i]),`${name}: exactly the yurts too close to an earlier one move (${moved.filter(Boolean).length})`);}}}

console.log(fails?`${fails} FAILURES`:'ALL OK');
process.exit(fails?1:0);
