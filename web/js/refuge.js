// Alpine mountain refuge (Berghütte) near the first summit: an enterable log Blockhaus with a gabled roof, shuttered
// windows that glow with the fire at night, a porch canopy, a stone chimney with smoke and a cozy interior (open
// hearth, candles, fur benches, table). All layout math lives in refugePlan.js (pure, checked by
// tools/refuge-check.mjs); this module only builds the meshes from it. Imported after valley.js, before xr.js.
// Uses no rnd() — hash() and fixed values only — so the seeded world layout is unchanged.
import * as THREE from './three.js';
import {hash} from './util.js';
import {meshHeight,footY,onGround} from './world.js';
import {scene,camera} from './renderer.js';
import {LI} from './lights.js';
import {std,weatherize} from './materials.js';
import {CIRCLES,addRoom} from './collision.js';
import {add} from './cabin.js';
import {canvasTex} from './textures.js';
import {addEmitter} from './effects.js';
import {state} from './state.js';
import {FUR_BROWN,FUR_CREAM,plankTex} from './interior.js';
import {CRACKLE} from './audio.js';
import {RW,RD,Y_WALL,RIDGE,TAN,OVH,GABLE_OVH,CH,BARGE,DOOR_W,DOOR_H,CX,CZ,RY,HX,HZ,FLOOR,DOOR,WALLS,FIRE_L,FIRE,SIT,OBSTACLES,courses,gableBoards,wallHalf,L2W} from './refugePlan.js';

// ---------- site ----------
const gy=meshHeight(CX,CZ), fl=FLOOR-gy;           // group origin; floor level above it
const g=new THREE.Group();g.position.set(CX,gy,CZ);g.rotation.y=RY;scene.add(g);

// ---------- textures + materials ----------
const rugTex=canvasTex(256,256,(g2,w,h)=>{g2.fillStyle='#6e2a1e';g2.fillRect(0,0,w,h);
  g2.fillStyle='#c8943a';g2.fillRect(10,10,w-20,h-20);g2.fillStyle='#6e2a1e';g2.fillRect(24,24,w-48,h-48);
  g2.fillStyle='#e8d6a8';g2.beginPath();g2.arc(w/2,h/2,40,0,7);g2.fill();
  g2.fillStyle='#6e2a1e';g2.beginPath();g2.arc(w/2,h/2,26,0,7);g2.fill();
  g2.strokeStyle='#c8943a';g2.lineWidth=3;
  for(let i=0;i<4;i++){const a=i*1.571;g2.beginPath();g2.moveTo(w/2+Math.cos(a)*46,h/2+Math.sin(a)*46);
    g2.lineTo(w/2+Math.cos(a)*70,h/2+Math.sin(a)*70);g2.stroke();}});
const floorTex=plankTex.clone();floorTex.needsUpdate=true;floorTex.repeat.set(3,2.4);
const logMat=weatherize(std(0x9a6b45,{flatShading:true,roughness:.95}),'wood');
const boardMat=weatherize(std(0xa87c52,{flatShading:true,roughness:.95}),'wood');
const roofMat=weatherize(std(0x3a322c,{flatShading:true,roughness:1}),'roof');
// warm grey stone blocks (foundation, chimney, hearth): a canvas texture, because flat grey reads as blue concrete in shadow
const stoneTex=canvasTex(256,256,(g2,w,h)=>{g2.fillStyle='#6e675c';g2.fillRect(0,0,w,h);
  let y=0,row=0;
  while(y<h){const bh=24+hash(row,3)*12;let x=-(row%2)*34;
    while(x<w){const bw=32+hash(row*7+x,5)*28,l=50+hash(x*3+row,7)*16;
      g2.fillStyle=`hsl(33,10%,${l}%)`;g2.fillRect(x+2,y+2,bw-4,bh-4);x+=bw;}
    y+=bh;row++;}});
stoneTex.wrapS=stoneTex.wrapT=THREE.RepeatWrapping;stoneTex.repeat.set(2,3);
const stoneMat=weatherize(std(0xffffff,{map:stoneTex,roughness:1}),'rock');
const plinthTex=stoneTex.clone();plinthTex.needsUpdate=true;plinthTex.repeat.set(9,1.2);
const plinthMat=weatherize(std(0xffffff,{map:plinthTex,roughness:1}),'rock');
const woodDark=std(0x4e3420,{roughness:.9}),shutterMat=std(0x3f5a3a,{roughness:.85});
const ironMat=std(0x3a3632,{roughness:.6,metalness:.4}),charMat=std(0x2e2018);
const candleMat=std(0xe8dcc0,{roughness:.8}),flameMat=new THREE.MeshBasicMaterial({color:0xffd27a});
const rugMat=std(0xffffff,{map:rugTex,roughness:1});
// the window panes face outward only (FrontSide): from outside they glow with the fire at night, from inside you look through
const glowMat=new THREE.MeshBasicMaterial({color:0xffa04a,transparent:true,opacity:0,depthWrite:false,side:THREE.FrontSide});

// ---------- instancing helper (unit geometries, per-instance scale/rotation/colour) ----------
const BOX=new THREE.BoxGeometry(1,1,1),CYL=new THREE.CylinderGeometry(1,1,1,10),SPH=new THREE.SphereGeometry(1,6,5),DODE=new THREE.DodecahedronGeometry(1,0);
const pool=(geo,mat,list,par=g)=>{if(!list.length)return null;const m=new THREE.InstancedMesh(geo,mat,list.length);
  const M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),s=new THREE.Vector3(),c=new THREE.Color();
  list.forEach((it,i)=>{p.set(it.x,it.y,it.z);e.set(it.rx||0,it.ry||0,it.rz||0);q.setFromEuler(e);s.set(it.sx,it.sy,it.sz);
    M.compose(p,q,s);m.setMatrixAt(i,M);if(it.c!==undefined){c.set(it.c);m.setColorAt(i,c);}});
  if(m.instanceColor)m.instanceColor.needsUpdate=true;
  m.castShadow=m.receiveShadow=true;par.add(m);return m;};

// ---------- log walls: horizontal courses from the plan, crossed corners on alternating courses ----------
// even courses: the x-walls (facade/back) run through the corner and protrude .28; the z-walls (gables) butt against
// them. Odd courses the other way round — classic Blockhaus corner notches, no interpenetration.
const LR=.14,logs=[],boards=[],frames=[],shutters=[],flowers=[],panes=[];
for(const w of WALLS){
  const along=w.axis==='x';
  for(const c of courses(w)){
    const k=Math.round(c.y0/CH),y=fl+c.y0+CH/2,half=wallHalf(w,c.y0+CH/2);
    const full=along?(k%2===0):(k%2===1);
    for(const [u0,u1] of c.segs){
      let a=u0,b=u1;
      if(full){if(a<=-half+1e-9)a-=.28;if(b>=half-1e-9)b+=.28;}
      else{if(a<=-half+1e-9)a+=LR;if(b>=half-1e-9)b-=LR;}
      if(b-a<.05)continue;
      const len=b-a,uc=(a+b)/2;
      if(along)logs.push({x:uc,y,z:w.at,sx:LR,sy:len,sz:LR,rz:Math.PI/2});
      else logs.push({x:w.at,y,z:uc,sx:LR,sy:len,sz:LR,rx:Math.PI/2});}}
  if(w.gable)for(const b of gableBoards(w))for(const [y0,y1] of b.segs)
    boards.push({x:w.at,y:fl+(y0+y1)/2,z:(b.u0+b.u1)/2,sx:.07,sy:y1-y0,sz:b.u1-b.u0-.012});}
pool(CYL,logMat,logs);pool(BOX,boardMat,boards);

// ---------- openings: frames, cross mullions, open shutters, flower boxes, glow panes; the door ----------
for(const w of WALLS){
  const along=w.axis==='x',out=w.out;
  const pos=(u,y,d)=>along?{x:u,y,z:w.at+out*d}:{x:w.at+out*d,y,z:u};
  // box on the wall: wu along the wall, wd across it
  const B=(u,y,d,wu,sy,wd,list=frames)=>{const p=pos(u,y,d);
    list.push(along?{x:p.x,y:p.y,z:p.z,sx:wu,sy,sz:wd}:{x:p.x,y:p.y,z:p.z,sx:wd,sy,sz:wu});};
  for(const o of w.openings){
    if(o.door){
      const y1=fl+o.y1;
      for(const s of [-1,1])B(o.u+s*(DOOR_W/2+.07),(fl+y1)/2+.05,out*.03,.14,o.y1+.24,.2);
      B(o.u,y1+.09,out*.03,DOOR_W+.32,.14,.2);
      const hinge=new THREE.Group();hinge.position.set(DOOR_W/2,fl,w.at+out*.1);hinge.rotation.y=-1.95;g.add(hinge);
      const leaf=new THREE.Mesh(new THREE.BoxGeometry(DOOR_W-.08,o.y1-.08,.06),std(0xffffff,{map:floorTex,roughness:.9}));
      leaf.position.set(-(DOOR_W-.08)/2,(o.y1-.08)/2,0);leaf.castShadow=leaf.receiveShadow=true;hinge.add(leaf);
      const hd=new THREE.Mesh(new THREE.SphereGeometry(.035,6,5),ironMat);hd.position.set(-(DOOR_W-.22),.95,.06);hinge.add(hd);
      continue;}
    const w2=o.w/2,y0=fl+o.y0,y1=fl+o.y1,h=o.y1-o.y0,ymid=fl+(o.y0+o.y1)/2;
    B(o.u,y0-.02,out*.03,o.w+.2,.12,.2);                       // sill
    B(o.u,y1+.02,out*.03,o.w+.2,.12,.2);                       // lintel
    for(const s of [-1,1])B(o.u+s*(w2+.05),ymid,out*.03,.12,h+.24,.2);   // jambs
    B(o.u,ymid,out*.05,.06,h,.12);                             // centre mullion
    B(o.u,ymid,out*.05,o.w,.06,.12);                           // cross bar
    const sw=o.w/2+.04;
    // one shutter per window, folded open against the wall on the outer side (the gable walls are too short for any)
    if(w.id==='facade'||w.id==='back'){const side=Math.sign(o.u)||1;
      B(o.u+side*(w2+.06+sw/2),ymid,out*.18,sw,h+.1,.05,shutters);}
    {const p=pos(o.u,ymid,out*.17);panes.push({x:p.x,y:p.y,z:p.z,w:o.w-.06,h:h-.06,
      ry:along?(out>0?0:Math.PI):(out>0?Math.PI/2:-Math.PI/2)});}
    if(w.id==='facade'||w.id==='gableA'){                      // flower box under the front windows
      B(o.u,y0-.17,out*.16,o.w+.16,.2,.26);
      for(let i=0;i<5;i++){const fp=pos(o.u+(i-2)*(o.w/4.4),y0-.03,out*.16);
        flowers.push({x:fp.x,y:fp.y,z:fp.z,sx:.055,sy:.05,sz:.055,c:[0xc8402e,0xe8a0b8,0xf0e8d8,0xe8c84a,0xc8402e][i]});}}}
}
pool(BOX,woodDark,frames);pool(BOX,shutterMat,shutters);
pool(SPH,std(0xffffff,{roughness:.8}),flowers);
for(const p of panes){const m=new THREE.Mesh(new THREE.PlaneGeometry(p.w,p.h),glowMat);
  m.position.set(p.x,p.y,p.z);m.rotation.y=p.ry;g.add(m);}

// ---------- porch canopy over the door ----------
for(const s of [-1,1])frames.push({x:s*.8,y:fl+2.3,z:RD+.32,sx:.08,sy:.08,sz:.75});
pool(BOX,woodDark,frames.splice(0,frames.length));
{const m=add(new THREE.BoxGeometry(2.0,.07,1.0),roofMat,0,fl+2.52,RD+.42,g);m.rotation.x=.38;}

// ---------- stone plinth: one tube around the footprint, bottom below the lowest ground, top just above the floor ----------
{const hx=RW+.18,hz=RD+.18;
  let lo=1e9;for(const [lx,lz] of [[hx,hz],[hx,-hz],[-hx,hz],[-hx,-hz],[0,hz],[0,-hz],[hx,0],[-hx,0]]){
    const p=L2W(lx,lz);lo=Math.min(lo,meshHeight(p[0],p[1]));}
  lo=lo-gy-.12;const ph=fl+.04-lo;
  // thetaStart=π/4 puts the 4 corners at (±.707,±.707); the scale alone then makes the axis-aligned rectangle
  // (three composes T·R·S — scale before rotation — so a mesh rotation would turn it into a diamond)
  const m=add(new THREE.CylinderGeometry(1,1,ph,4,1,true,Math.PI/4),plinthMat,0,lo+ph/2,0,g);
  m.scale.set(hx/.7071,1,hz/.7071);
  onGround(m,'base','refuge plinth');}

// ---------- wooden steps up to the door (the floor lies ~.8 m above the ground in front) ----------
{const gd=Math.min(meshHeight(...L2W(0,RD+.4)),meshHeight(...L2W(-.5,RD+.8)),meshHeight(...L2W(.5,RD+.8)))-gy;
  const rise=fl-gd;
  if(rise>.12){const n=Math.max(1,Math.round(rise/.26));
    for(let i=0;i<n;i++){const top=fl-rise*(i+1)/(n+1),z=RD+.28+i*.34,wb=L2W(0,z);
      const lo2=footY(wb[0],wb[1],.75,12)-gy-.08;
      onGround(add(new THREE.BoxGeometry(1.35,top-lo2,.36),woodDark,0,(top+lo2)/2,z,g),'base','refuge step');}}}

// ---------- gabled roof: two slopes meeting the wall top exactly, ridge beam, purlins, barge boards, rafter tails ----------
const A=Math.atan(TAN),L=(RD+OVH)*Math.hypot(1,TAN),eaveY=RIDGE-(RD+OVH)*TAN,midY=(RIDGE+eaveY)/2,midZ=(RD+OVH)/2;
for(const s of [1,-1]){
  const r=add(new THREE.BoxGeometry(2*(RW+GABLE_OVH),.1,L),roofMat,0,fl+midY,s*midZ,g);r.rotation.x=s*A;
  for(const sx of [-1,1]){const bb=add(new THREE.BoxGeometry(.07,BARGE,L),woodDark,sx*(RW+.03),fl+midY+.06,s*midZ,g);bb.rotation.x=s*A;}
  const pu=add(new THREE.CylinderGeometry(.07,.07,2*(RW+GABLE_OVH+.14),7),woodDark,0,fl+RIDGE-midZ*TAN-.14,s*midZ,g);pu.rotation.z=Math.PI/2;
  for(let i=-2;i<=2;i++){const rt=add(new THREE.BoxGeometry(.08,.1,OVH+.15),woodDark,i*1.05,fl+eaveY+.03,s*(RD+OVH/2),g);rt.rotation.x=s*A;}}
{const rb=add(new THREE.CylinderGeometry(.1,.1,2*(RW+GABLE_OVH),8),woodDark,0,fl+RIDGE+.03,0,g);rb.rotation.z=Math.PI/2;}

// ---------- stone chimney on the south gable, with smoke ----------
{const cxl=RW+.3,czl=FIRE_L.z,wb=L2W(cxl,czl),lo3=footY(wb[0],wb[1],.45,10)-gy-.12,top=fl+RIDGE+.5;
  onGround(add(new THREE.BoxGeometry(.45,top-lo3,.45),stoneMat,cxl,(top+lo3)/2,czl,g),'base','refuge chimney');
  add(new THREE.BoxGeometry(.6,.1,.6),stoneMat,cxl,top+.02,czl,g);
  addEmitter('smoke',wb[0],gy+top+.2,wb[1]);}

// ---------- interior (group `inner`, hidden beyond ~40 m) ----------
const inner=new THREE.Group();g.add(inner);
const ia=(geo,mat,x,y,z,ry=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,fl+y,z);m.rotation.y=ry;
  m.castShadow=m.receiveShadow=true;inner.add(m);return m;};
// plank floor + rug
ia(new THREE.BoxGeometry(2*RW,.12,2*RD),std(0xffffff,{map:floorTex,roughness:.9}),0,-.06,0);
ia(new THREE.PlaneGeometry(2.0,1.5).rotateX(-Math.PI/2),rugMat,0,.008,.3);
// ceiling: slope linings, rafters, collar ties (under the roof planes)
for(const s of [1,-1]){
  const li=ia(new THREE.BoxGeometry(2*RW,.04,L-.15),boardMat,0,midY-.1,s*(midZ-.02));li.rotation.x=s*A;
  const raft=[];for(let i=-2;i<=2;i++)raft.push({x:i*1.05,y:fl+midY-.2,z:s*(midZ-.06),sx:.07,sy:.09,sz:L-.3,rx:s*A});
  pool(BOX,woodDark,raft,inner);}
for(const sx of [-1,1])ia(new THREE.BoxGeometry(.09,.09,2.7),woodDark,sx*1.2,2.95,0);
// hearth against the south gable, under the chimney: stone ring, charred logs, embers, kettle
{const st=[];for(let i=0;i<10;i++){const a=i/10*6.283,r=.5+hash(i,7.1)*.06;
    st.push({x:FIRE_L.x+Math.cos(a)*r,y:fl+.08,z:FIRE_L.z+Math.sin(a)*r,sx:.15+hash(i,3.3)*.05,sy:.12+hash(i,5.1)*.04,sz:.15+hash(i,9.2)*.05,
      rx:hash(i,1.3)*3,ry:hash(i,2.9)*3,rz:0});}
  pool(DODE,stoneMat,st,inner);
  for(let i=0;i<3;i++){const l=ia(new THREE.CylinderGeometry(.05,.07,.7,6),charMat,FIRE_L.x,.12,FIRE_L.z);l.rotation.set(1.25,i*2.1,0);}
  ia(new THREE.CircleGeometry(.42,16).rotateX(-Math.PI/2),std(0x2a1d14,{emissive:0x5a1a04}),FIRE_L.x,.012,FIRE_L.z);
  const k=new THREE.Group();k.position.set(FIRE_L.x-.42,fl+.2,FIRE_L.z+.3);inner.add(k);
  [[new THREE.CylinderGeometry(.11,.15,.2,12),0,0,0],[new THREE.ConeGeometry(.11,.07,12),0,.135,0],[new THREE.CylinderGeometry(.018,.03,.18,6),.16,.03,0]].forEach(([geo,x,y,z])=>{
    const q=new THREE.Mesh(geo,ironMat);q.position.set(x,y,z);k.add(q);});
  k.children[2].rotation.z=-1;
  const hd=new THREE.Mesh(new THREE.TorusGeometry(.1,.008,4,12,Math.PI),ironMat);hd.position.y=.14;k.add(hd);
  // chimney breast inside
  ia(new THREE.BoxGeometry(.44,Y_WALL,.2),stoneMat,RW-.14,Y_WALL/2,FIRE_L.z);}
// fire light, flames, crackle (world space)
const fireLight=new THREE.PointLight(0xff9a48,0,4.5,2);fireLight.castShadow=false;
fireLight.position.set(FIRE.x,FLOOR+.85,FIRE.z);scene.add(fireLight);
addEmitter('flame',FIRE.x,FLOOR+.12,FIRE.z,{dry:true});
CRACKLE.push({x:FIRE.x,y:FLOOR+.5,z:FIRE.z,r:10,v:.2});
// candles: shelf on the back wall, table, hearth side — one shared warm point light
const candleAt=(lx,lz,ly)=>{ia(new THREE.CylinderGeometry(.025,.03,.12,8),candleMat,lx,ly+.06,lz);
  const f=new THREE.Mesh(new THREE.SphereGeometry(.018,6,6),flameMat);f.position.set(lx,fl+ly+.14,lz);inner.add(f);};
ia(new THREE.BoxGeometry(.8,.05,.24),woodDark,-1.0,1.35,-RD+.14);
candleAt(-1.2,-RD+.14,1.42);candleAt(-.8,-RD+.14,1.42);
ia(new THREE.BoxGeometry(.12,.18,.12),std(0x2a2520,{emissive:0x3a2a10}),-1.0,1.47,-RD+.14);
const candleLight=new THREE.PointLight(0xffc878,0,3.2,2);candleLight.castShadow=false;
{const p=L2W(-.6,-.3);candleLight.position.set(p[0],FLOOR+1.5,p[1]);scene.add(candleLight);}
// benches with furs and cushions: back wall + north gable
{const bench=(cx,cz,w,d,ry,fur,cush)=>{
  const b=new THREE.Group();b.position.set(cx,fl,cz);b.rotation.y=ry;inner.add(b);
  const box=(ww,hh,dd,mat,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(ww,hh,dd),mat);m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;b.add(m);return m;};
  box(w,.35,d,std(0xffffff,{map:floorTex,roughness:.9}),0,.175,0);
  box(w,.45,.06,woodDark,0,.55,-d/2+.03);
  box(w-.1,.08,d-.06,std(0xffffff,{map:fur,roughness:1}),0,.39,0);
  cush.forEach((col,i)=>{const m=box(.38,.12,.28,std(col,{roughness:1}),-.45+i*.45,.47,.14);m.rotation.x=-.4;});};
  bench(-1.0,-RD+.45,2.0,.6,0,FUR_BROWN,[0xa8321f,0xd8a23a]);
  bench(-RW+.45,-.9,1.6,.6,Math.PI/2,FUR_CREAM,[0x2f4f7a,0xa8321f]);}
// table by the facade window: top, legs, candle, cup, bowl
{const tx=-1.2,tz=RD-.8;
  ia(new THREE.CylinderGeometry(.38,.38,.05,20),std(0xffffff,{map:floorTex,roughness:.9}),tx,.72,tz);
  for(let i=0;i<3;i++){const a=i*2.094+.5;ia(new THREE.CylinderGeometry(.03,.03,.7,6),woodDark,tx+Math.cos(a)*.26,.36,tz+Math.sin(a)*.26);}
  candleAt(tx+.14,tz,.75);
  ia(new THREE.CylinderGeometry(.06,.05,.08,10),std(0x3d6aa8,{roughness:.35}),tx-.14,.79,tz+.1);
  ia(new THREE.SphereGeometry(.07,10,5,0,6.283,Math.PI/2,Math.PI/2),std(0x8a6a48,{roughness:.4,side:THREE.DoubleSide}),tx-.1,.77,tz-.15).rotation.x=Math.PI;}
// wall hanging above the north bench
ia(new THREE.PlaneGeometry(.9,.7),std(0xffffff,{map:rugTex,roughness:1,side:THREE.DoubleSide}),-RW+.07,1.5,-.9,Math.PI/2);

// ---------- warm light spill on the ground in front of the facade ----------
const spillLight=new THREE.PointLight(0xffa94d,0,8,2);spillLight.castShadow=false;
{const p=L2W(0,RD+1.3);spillLight.position.set(p[0],FLOOR+1.6,p[1]);scene.add(spillLight);}

// ---------- room registry: rectangular walls with the door gap, floor, indoor, rain cover; interior obstacles ----------
addRoom(CX,CZ,Math.hypot(HX,HZ),FLOOR,DOOR.dirX,DOOR.dirZ,DOOR_W,RIDGE,{hw:HX,hd:HZ});
for(const o of OBSTACLES)CIRCLES.push([o.x,o.z,o.r]);

export const REFUGE={x:CX,z:CZ,floorY:FLOOR,fx:FIRE.x,fz:FIRE.z,sx:SIT.x,sz:SIT.z,light:fireLight,candleLight,inner};

// ---------- per-frame: fire + candle flicker, window glow, light spill, interior distance culling ----------
const _v=new THREE.Vector3();
export function updateRefuge(dt,env){
  camera.getWorldPosition(_v);
  inner.visible=Math.hypot(_v.x-CX,_v.z-CZ)<40;
  const flick=.8+.2*Math.sin(state.T*11.3)*Math.sin(state.T*6.7+2)+.07*Math.random();
  fireLight.intensity=(1.1+env.night*.9)*flick*LI;
  candleLight.intensity=(.35+env.night*.5)*(.85+.15*Math.sin(state.T*13.7)*Math.sin(state.T*8.1+1)+.05*Math.random())*LI;
  spillLight.intensity=env.glow*flick*1.5*LI;        // firelight through the door and windows
  glowMat.opacity=env.glow*(.38+.25*flick);           // the window panes glow with the fire
}
