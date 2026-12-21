// Alpine mountain refuge (web/js/refugePlan.js + refuge.js): site choice, log-course wall segmentation with door/window
// openings, gabled roof geometry, summit-cairn clearance, and the rectangular room collision (collision.js addRoom rect).
// The plan module is pure (no three, no rnd) so it imports in node; refuge.js builds the meshes from it in the browser.
// Usage: node tools/refuge-check.mjs [--mobile]   (--mobile: the coarse phone terrain grid)
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import {registerHooks} from 'node:module';

const mobile=process.argv.includes('--mobile');
globalThis.matchMedia=()=>({matches:mobile});
globalThis.innerWidth=1200;globalThis.innerHeight=800;
const STUB='export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}\nexport const ColorManagement={enabled:true};';
registerHooks({resolve:(s,c,next)=>s==='three'?{url:'data:text/javascript,'+encodeURIComponent(STUB),shortCircuit:true}:next(s,c)});
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const imp=f=>import(url.pathToFileURL(path.join(root,f)).href);
const W=await imp('web/js/world.js'),C=await imp('web/js/collision.js');

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};

// ---------- the plan module exists and is pure ----------
let P=null;
try{P=await imp('web/js/refugePlan.js');}catch(e){ok(false,'web/js/refugePlan.js imports in node ('+e.message+')');}
if(!P){console.log(`1 FAILURES`);process.exit(1);}
ok(true,'web/js/refugePlan.js imports in node');
const need=['RW','RD','Y_WALL','RIDGE','TAN','OVH','GABLE_OVH','CH','BW','BARGE','DOOR_W','DOOR_H','CX','CZ','RY','HX','HZ','FLOOR','DOOR','WALLS','CAIRN','OBSTACLES','courses','gableBoards','wallHalf','FIRE','SIT'];
for(const k of need)ok(P[k]!==undefined,`refugePlan exports ${k}`);
if(fails){console.log(`${fails} FAILURES`);process.exit(1);}
const {RW,RD,Y_WALL,RIDGE,TAN,OVH,GABLE_OVH,CH,BW,DOOR_W,DOOR_H,CX,CZ,RY,HX,HZ,FLOOR,DOOR,WALLS,CAIRN,OBSTACLES,courses,gableBoards,wallHalf,FIRE,SIT}=P;

// ---------- site: near the summit, flat enough, door reachable, facade seen from the trail ----------
const S=W.SUMMITS[0];
const g=(x,z)=>Math.max(W.heightAt(x,z),W.meshHeight(x,z));
ok(Math.hypot(CX-S[0],CZ-S[1])<=6,'site within 6 m of SUMMITS[0]');
ok(Math.abs(RY+Math.PI/2)<1e-9&&DOOR.dirX===-1&&DOOR.dirZ===0,'door faces world -x (west, toward the trail), hut axis-aligned');
ok(Math.abs(HX-RD)<1e-9&&Math.abs(HZ-RW)<1e-9,'world footprint half extents match the rotated local frame (HX=RD, HZ=RW)');
{let hi=-99,lo=99;
  for(let x=CX-HX;x<=CX+HX+.01;x+=.4)for(let z=CZ-HZ;z<=CZ+HZ+.01;z+=.4){const h=g(x,z);hi=Math.max(hi,h);lo=Math.min(lo,h);}
  ok(hi-lo<=1.5,`footprint flatness ${(hi-lo).toFixed(2)} m <= 1.5 (terrace plinth takes the rest)`);
  ok(FLOOR>=hi-.001&&FLOOR<=hi+.2,`FLOOR ${FLOOR.toFixed(2)} sits on the highest ground under the footprint (${hi.toFixed(2)})`);}
// door front area: small step down, not buried
{let fmin=99,fmax=-99;
  for(let a=-1.2;a<=1.2;a+=.6)for(let d=.2;d<=2.2;d+=.5){const h=g(DOOR.x-d,DOOR.z+a);fmin=Math.min(fmin,h);fmax=Math.max(fmax,h);}
  const step=FLOOR-fmin;
  ok(step<=1.2&&step>-.15,`door step ${step.toFixed(2)} m in (-.15, 1.2] (wooden steps outside)`);
  ok(fmax<=FLOOR+.15,`door front not buried (max ground ${fmax.toFixed(2)} <= FLOOR+.15)`);}
// approach on foot: terrain-to-terrain from .85 m out to 5 m out along the door centre line (the floor->terrain
// jump at the wall is covered by the room's tooSteep exemption, tested below)
{let prev=g(DOOR.x-.85,DOOR.z),bad=null;
  for(let d=.85+.25;d<=5&&!bad;d+=.25){const h=g(DOOR.x-d,DOOR.z),dd=h-prev;
    if(Math.abs(dd)>.45)bad='jump';else if(dd>.25*1.25)bad='climb';else if(-dd>.25*1.6)bad='drop';prev=h;}
  ok(!bad,`walkable approach west of the door${bad?' — '+bad:''}`);}
// near the trail, but the wall keeps clear of it; and the facade is visible from the trail
{const TP=W.MTRAILS[0].pts;let td=1e9,vis=false;
  for(let i=Math.max(0,TP.length-16);i<TP.length;i++){
    const d=Math.hypot(TP[i][0]-CX,TP[i][1]-CZ);td=Math.min(td,d);
    const vx=TP[i][0]-DOOR.x,vz=TP[i][1]-DOOR.z,l=Math.hypot(vx,vz)||1;
    if(l<12&&(DOOR.dirX*vx+DOOR.dirZ*vz)/l>.2)vis=true;}
  ok(td>HX+1.5&&td<9,`trail distance ${td.toFixed(1)} m: wall keeps ${(td-HX).toFixed(1)} m clear, hut near the trail`);
  ok(vis,'the door facade is visible from a trail point (dot(normal, dir) > .2 within 12 m)');}

// ---------- the summit cairn is moved clear of the door ----------
ok(Array.isArray(W.SUMMIT_CAIRN_OFF)&&W.SUMMIT_CAIRN_OFF.length===W.SUMMITS.length,'world.js exports SUMMIT_CAIRN_OFF per summit');
ok(Math.hypot(...W.SUMMIT_CAIRN_OFF[0])>1,'the first summit cairn is offset (moved away from the refuge)');
ok(Math.abs(CAIRN.x-(S[0]+W.SUMMIT_CAIRN_OFF[0][0]))<1e-9&&Math.abs(CAIRN.z-(S[1]+W.SUMMIT_CAIRN_OFF[0][1]))<1e-9,'plan CAIRN = summit + offset');
{const d=Math.hypot(CAIRN.x-DOOR.x,CAIRN.z-DOOR.z);
  ok(d>=3.5,`cairn ${d.toFixed(1)} m from the door (>= 3.5)`);
  const inFp=Math.abs(CAIRN.x-CX)<HX+1&&Math.abs(CAIRN.z-CZ)<HZ+1;
  ok(!inFp,'cairn outside the footprint + 1 m margin');
  const inCorr=CAIRN.x<DOOR.x&&CAIRN.x>DOOR.x-6&&Math.abs(CAIRN.z-DOOR.z)<1.8;
  ok(!inCorr,'cairn not in the 6 m door corridor');}
ok(fs.readFileSync(path.join(root,'web/js/props.js'),'utf8').includes('SUMMIT_CAIRN_OFF'),'props.js places the summit cairns via SUMMIT_CAIRN_OFF');

// ---------- walls and log courses ----------
ok(WALLS.length===4,'4 walls (facade, back, two gables)');
{const ids=WALLS.map(w=>w.id).sort().join(',');
  ok(ids==='back,facade,gableA,gableB',`wall ids ${ids}`);}
// openings fit their wall, don't overlap each other, and are course-aligned
for(const w of WALLS){
  for(const o of w.openings){
    const half=wallHalf(w,o.y1);
    ok(Math.abs(o.u)+o.w/2<=half-.05,`${w.id} opening u=${o.u} w=${o.w} fits the wall half ${half.toFixed(2)} at its top y=${o.y1}`);
    ok(Math.abs(o.y0/CH-Math.round(o.y0/CH))<1e-9&&Math.abs(o.y1/CH-Math.round(o.y1/CH))<1e-9,`${w.id} opening y ${o.y0}..${o.y1} is course-aligned (CH=${CH})`);
    ok(o.y0>=0&&o.y1<=RIDGE,`${w.id} opening within 0..RIDGE`);}
  for(let i=0;i<w.openings.length;i++)for(let j=i+1;j<w.openings.length;j++){
    const a=w.openings[i],b=w.openings[j];
    const overlap=Math.abs(a.u-b.u)<(a.w+b.w)/2&&a.y0<b.y1&&b.y0<a.y1;
    ok(!overlap,`${w.id} openings ${i}/${j} don't overlap`);}}
// courses: segs inside the wall, no seg crosses an opening, full coverage (segs + openings = the whole width)
for(const w of WALLS){
  const cs=courses(w);
  ok(cs.length>0,`${w.id} has log courses`);
  let bad=null;
  for(const c of cs){
    const half=wallHalf(w,(c.y0+c.y1)/2);
    for(const [a,b] of c.segs){
      if(a<-half-1e-9||b>half+1e-9||b<=a)bad='seg outside wall';
      for(const o of w.openings){
        if(c.y0>=o.y1-1e-9||o.y0>=c.y1-1e-9)continue;
        const oa=o.u-o.w/2,ob=o.u+o.w/2;
        if(Math.min(b,ob)-Math.max(a,oa)>1e-9)bad='seg crosses opening';}}
    // coverage: walk the course width; every point is in a seg or in a vertically-overlapping opening
    for(let u=-half;u<=half&&!bad;u+=.05){
      const inSeg=c.segs.some(([a,b])=>u>=a-1e-9&&u<=b+1e-9);
      const inOpen=w.openings.some(o=>!(c.y0>=o.y1-1e-9||o.y0>=c.y1-1e-9)&&u>=o.u-o.w/2-1e-9&&u<=o.u+o.w/2+1e-9);
      if(!inSeg&&!inOpen)bad='gap at u='+u.toFixed(2);}
    if(bad)break;}
  ok(!bad,`${w.id} courses: segs inside, no crossing, no gaps${bad?' — '+bad:''}`);}
// the door: a real gap below DOOR_H on the facade, solid lintel course above
{const f=WALLS.find(w=>w.id==='facade'),door=f.openings.find(o=>o.door);
  ok(door&&Math.abs(door.u)<1e-9&&Math.abs(door.w-DOOR_W)<1e-9&&door.y0===0&&Math.abs(door.y1-DOOR_H)<1e-9,'facade has the centred door opening 0..DOOR_H');
  const below=courses(f).filter(c=>c.y1<=DOOR_H+1e-9),above=courses(f).filter(c=>c.y0>=DOOR_H-1e-9);
  ok(below.length>0&&below.every(c=>!c.segs.some(([a,b])=>a<-DOOR_W/2+1e-9&&b>DOOR_W/2-1e-9)),'every course below the door top leaves the door gap open');
  ok(above.length>0&&above.every(c=>c.segs.some(([a,b])=>a<=-DOOR_W/2+1e-9&&b>=DOOR_W/2-1e-9)),'the course above the door is a solid lintel across the gap');}
// gable triangles: vertical boards fill the triangle up to the roof plane, minus the high openings
for(const w of WALLS.filter(w=>w.gable)){
  const bs=gableBoards(w);
  ok(bs.length>0,`${w.id} has gable boards`);
  // high openings align with board edges, so the y-split never cuts a neighbouring board
  const edges=new Set(bs.flatMap(b=>[b.u0.toFixed(9),b.u1.toFixed(9)]));
  for(const o of w.openings.filter(o=>o.y0>=Y_WALL-1e-9))
    ok(edges.has((o.u-o.w/2).toFixed(9))&&edges.has((o.u+o.w/2).toFixed(9)),`${w.id} high opening u=${o.u} w=${o.w} aligns with board edges`);
  let bad=null;
  for(const b of bs){
    if(b.u0<-RD-1e-9||b.u1>RD+1e-9||b.u1<=b.u0)bad='board outside the gable';
    const uc=(b.u0+b.u1)/2,roofUC=RIDGE-Math.abs(uc)*TAN;
    for(const [y0,y1] of b.segs){
      if(y0<Y_WALL-1e-9)bad='board below the eave';
      if(y1>roofUC+.1)bad='board pokes too far through the roof plane';
      for(const o of w.openings){
        if(o.y0<Y_WALL-1e-9)continue;
        if(o.u+o.w/2<=b.u0+1e-9||o.u-o.w/2>=b.u1-1e-9)continue;
        if(Math.min(y1,o.y1)-Math.max(y0,o.y0)>1e-9)bad='board crosses a high opening';}}}
  // coverage: every point of the triangle below the barge board is in a board or in a high opening
  for(let u=-RD;u<=RD&&!bad;u+=.09){
    const top=RIDGE-Math.abs(u)*TAN-P.BARGE;
    for(let y=Y_WALL+.05;y<top&&!bad;y+=.1){
      const inBoard=bs.some(b=>u>=b.u0-1e-9&&u<=b.u1+1e-9&&b.segs.some(([a,c])=>y>=a-1e-9&&y<=c+1e-9));
      const inOpen=w.openings.some(o=>o.y0>=Y_WALL-1e-9&&u>=o.u-o.w/2-1e-9&&u<=o.u+o.w/2+1e-9&&y>=o.y0-1e-9&&y<=o.y1+1e-9);
      if(!inBoard&&!inOpen)bad='gap at u='+u.toFixed(2)+' y='+y.toFixed(2);}}
  ok(!bad,`${w.id} gable boards: inside the triangle, no crossing, no gaps${bad?' — '+bad:''}`);}
// windows: enough of them, low ones within the wall height, facade windows flank the door
{const wins=[];for(const w of WALLS)for(const o of w.openings)if(o.win)wins.push([w.id,o]);
  ok(wins.length>=5,`at least 5 windows (got ${wins.length})`);
  ok(wins.every(([id,o])=>o.y1<=Y_WALL+1e-9||id.startsWith('gable')),('low windows stay under the eave, gable windows above it'));
  const f=WALLS.find(w=>w.id==='facade'),fw=f.openings.filter(o=>o.win);
  ok(fw.length===2&&fw.every(o=>Math.abs(o.u)-o.w/2>DOOR_W/2+.2),'two facade windows flank the door with a pier');}

// ---------- gabled roof ----------
ok(RIDGE>Y_WALL+.8,`ridge ${RIDGE} well above the eave wall ${Y_WALL}`);
ok(TAN>=.35&&TAN<=.6,`roof pitch tan ${TAN} (19..31 degrees, alpine)`);
ok(OVH>=.4&&GABLE_OVH>=.35,`overhangs eave ${OVH} / gable ${GABLE_OVH} (>= .4/.35)`);
ok(Math.abs((RIDGE-Y_WALL)-RD*TAN)<1e-9,'roof plane meets the wall top exactly at z=±RD (no slit under the eave)');

// ---------- rectangular room collision (collision.js addRoom with rect) ----------
{const room=C.addRoom(CX,CZ,Math.hypot(HX,HZ),FLOOR,DOOR.dirX,DOOR.dirZ,DOOR_W,RIDGE,{hw:HX,hd:HZ});
  ok(C.ROOMS.includes(room)&&room.hw===HX&&room.hd===HZ,'addRoom registers the rectangular room (hw/hd kept)');
  // walk in from 3.5 m west of the door to the centre, .05 m steps, then on toward the fire (stops before the hearth ring)
  for(const o of OBSTACLES)C.CIRCLES.push([o.x,o.z,o.r]);
  let bad=null;
  for(let x=DOOR.x-3.5;x<=CX+.6&&!bad;x+=.05){
    if(C.blocked(x,DOOR.z,FLOOR))bad=['blocked',x];
    else if(x>DOOR.x-.01&&C.tooSteep(x-.05,DOOR.z,x,DOOR.z,FLOOR))bad=['too steep',x];}
  ok(!bad,`walk in through the door to the centre${bad?` — ${bad[0]} at x=${bad[1].toFixed(2)}`:''}`);
  bad=null;
  for(let t=0;t<=1&&!bad;t+=.05){const x=CX+(FIRE.x-CX)*t*.35,z=DOOR.z+(FIRE.z-DOOR.z)*t*.35;
    if(C.blocked(x,z,FLOOR))bad=['blocked',x,z];}
  ok(!bad,`walk from the centre toward the fire (up to the hearth ring)${bad?` — ${bad[0]} at ${bad[1].toFixed(2)},${bad[2].toFixed(2)}`:''}`);
  ok(C.blocked(FIRE.x,FIRE.z,FLOOR),'the hearth ring blocks walking into the fire');
  bad=null;
  for(let x=CX+.6;x>=DOOR.x-3.5&&!bad;x-=.05)if(C.tooSteep(x,DOOR.z,x-.05,DOOR.z,FLOOR))bad=x;
  ok(bad===null,`walk back out through the door${bad!==null?` — too steep at x=${bad.toFixed(2)}`:''}`);
  // the walls block everywhere except the door gap
  const open=[];
  for(let z=CZ-HZ-.3;z<=CZ+HZ+.3;z+=.3){           // west wall (door wall), outside face
    if(Math.abs(z-DOOR.z)<DOOR_W/2-.3)continue;     // the door gap itself
    if(!C.blocked(DOOR.x-.35,z,FLOOR))open.push(['west',z.toFixed(2)]);}
  for(let x=CX-HX-.3;x<=CX+HX+.3;x+=.3){           // south + north walls
    if(!C.blocked(x,CZ+HZ+.35,FLOOR))open.push(['south',x.toFixed(2)]);
    if(!C.blocked(x,CZ-HZ-.35,FLOOR))open.push(['north',x.toFixed(2)]);}
  for(let z=CZ-HZ-.3;z<=CZ+HZ+.3;z+=.3)if(!C.blocked(CX+HX+.35,z,FLOOR))open.push(['east',z.toFixed(2)]);
  ok(!open.length,`all four walls block outside the door${open.length?' — open at '+JSON.stringify(open.slice(0,6)):''}`);
  // floor, indoor, rain cover
  ok(C.floorAt(CX,CZ)===FLOOR&&C.floorAt(CX+HX-.3,CZ+HZ-.3)===FLOOR,'floorAt inside = FLOOR (centre and corner)');
  ok(C.isInside(CX,CZ)&&!C.isInside(DOOR.x-1,DOOR.z),'isInside: true inside, false outside the door');
  ok(C.covered(CX,FLOOR+1,CZ)&&!C.covered(CX,FLOOR+RIDGE+.5,CZ)&&!C.covered(DOOR.x-1,FLOOR+1,DOOR.z),'covered under the roof, not above it, not outside');
  // the threshold step is real, and the room exemption makes it walkable
  const gOut=g(DOOR.x-.5,DOOR.z);
  ok(Math.abs(FLOOR-gOut)>.45,`the door threshold is a real step (${(FLOOR-gOut).toFixed(2)} m floor vs outside ground)`);
  ok(!C.tooSteep(DOOR.x+.2,DOOR.z,DOOR.x-.5,DOOR.z,FLOOR),'the room exemption makes the threshold step walkable');
  // interior obstacles sit inside the footprint
  ok(OBSTACLES.length>=3&&OBSTACLES.every(o=>Math.abs(o.x-CX)<HX&&Math.abs(o.z-CZ)<HZ&&o.r>0),'interior obstacles (hearth, table, benches) inside the footprint');}

// ---------- source invariants ----------
const src=f=>fs.readFileSync(path.join(root,f),'utf8');
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
for(const f of ['web/js/refuge.js','web/js/refugePlan.js'])
  ok(!/\brnd\s*\(/.test(strip(src(f))),`${f} uses no rnd() (seeded world layout unchanged)`);
ok(src('web/js/refuge.js').includes("from './refugePlan.js'"),"refuge.js imports the plan as './refugePlan.js' (deploy sed pattern)");
ok(/export const REFUGE=\{/.test(src('web/js/refuge.js'))&&/export function updateRefuge\(/.test(src('web/js/refuge.js')),'refuge.js exports REFUGE and updateRefuge');
ok(src('web/js/xr.js').includes('Berghütte')&&src('web/js/xr.js').includes('REFUGE'),"xr.js keeps the 'Berghütte' VR viewpoint");
ok(src('web/js/main.js').includes("load('./refuge.js')")&&src('web/js/main.js').includes('updateRefuge'),'main.js loads refuge.js and calls updateRefuge');
const html=src('web/index.html');
ok(html.includes('js/refuge.js')&&html.includes('js/refugePlan.js'),'index.html preloads refuge.js and refugePlan.js');

console.log(fails?`${fails} FAILURES`:'all refuge checks passed');
process.exit(fails?1:0);
