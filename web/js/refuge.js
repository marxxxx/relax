// Mountain refuge (Berghütte) near the first summit: a small enterable stone bothy with an open fire,
// candles and cozy furnishings. Imported after valley.js, before xr.js. Uses no rnd() — hash() and fixed
// values only — so the seeded world layout is unchanged.
import * as THREE from './three.js';
import {hash} from './util.js';
import {SUMMITS,heightAt,meshHeight,footY,onGround} from './world.js';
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

// ---------- site: a flat-ish spot ~4 m NE of SUMMITS[0], door facing back down the trail (south) ----------
const S=SUMMITS[0];
const RX=S[0]+2.0, RZ=S[1]-3.5;   // world x,z of the refuge centre
const R=2.8;                       // inner radius (wall at 2.8..3.0)
const DOOR_G=1.06/3;               // doorway angle gap (same as the yurt: door at local +z = theta 0)
// door faces the trail approach: from the refuge toward the summit and down the trail (+z world)
const dirX=S[0]-RX, dirZ=S[1]-RZ, dl=Math.hypot(dirX,dirZ)||1;
const doorDirX=dirX/dl, doorDirZ=dirZ/dl;   // unit vector centre -> door
const ry=Math.atan2(doorDirX,doorDirZ);      // group rotation.y so local +z points at the door

// ---------- textures ----------
const woodTex=canvasTex(256,256,(g,w,h)=>{const n=7,pw=w/n;for(let i=0;i<n;i++){const l=32+hash(i,7)*12;
  g.fillStyle=`hsl(28,35%,${l}%)`;g.fillRect(i*pw,0,pw,h);
  g.fillStyle='rgba(20,12,6,.5)';g.fillRect(i*pw,0,2,h);
  g.globalAlpha=.08;for(let k=0;k<10;k++){g.fillStyle=hash(i*10+k,3)<.5?'#000':'#c09060';g.fillRect(i*pw+hash(i+k,1)*pw,0,1,h);}g.globalAlpha=1;}});
woodTex.wrapS=woodTex.wrapT=THREE.RepeatWrapping;
const rugTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#6e2a1e';g.fillRect(0,0,w,h);
  g.fillStyle='#c8943a';g.fillRect(10,10,w-20,h-20);g.fillStyle='#6e2a1e';g.fillRect(24,24,w-48,h-48);
  g.fillStyle='#e8d6a8';g.beginPath();g.arc(w/2,h/2,40,0,7);g.fill();
  g.fillStyle='#6e2a1e';g.beginPath();g.arc(w/2,h/2,26,0,7);g.fill();
  g.strokeStyle='#c8943a';g.lineWidth=3;
  for(let i=0;i<4;i++){const a=i*1.571;g.beginPath();g.moveTo(w/2+Math.cos(a)*46,h/2+Math.sin(a)*46);
    g.lineTo(w/2+Math.cos(a)*70,h/2+Math.sin(a)*70);g.stroke();}});

// ---------- materials ----------
// flat-shaded warm grey stone (matches the low-poly cairns/rocks aesthetic; a texture on a
// curved cylinder UV wraps into stripes, so solid + flatShading reads better)
const stoneMat=weatherize(std(0x9a8f80,{flatShading:true,roughness:1}),'rock');
const roofMat=weatherize(std(0x5a5048,{flatShading:true,roughness:1,side:THREE.DoubleSide}),'roof');
const woodMat=std(0xffffff,{map:woodTex,roughness:.9});
const woodDark=std(0x4e3420),charMat=std(0x2e2018),ironMat=std(0x3a3632,{roughness:.6,metalness:.4});

// ---------- shell ----------
const gy=meshHeight(RX,RZ);
const g=new THREE.Group();g.position.set(RX,gy,RZ);g.rotation.y=ry;scene.add(g);
const c=Math.cos(ry),s=Math.sin(ry);
const W2=(lx,lz)=>[RX+lx*c+lz*s,RZ-lx*s+lz*c];   // local -> world xz

// wall goes down to the lowest ground under its rim (footY): no gap on the downhill side
const wallDrop=gy-footY(RX,RZ,3.0,48)+.05, wallH=2.4+wallDrop;
// outer stone wall with the doorway cut out
onGround(add(new THREE.CylinderGeometry(3.0,3.0,wallH,24,1,true,DOOR_G/2,6.283-DOOR_G),stoneMat,0,wallH/2-wallDrop,0,g),'base','refuge wall');
add(new THREE.CylinderGeometry(3.0,3.0,.4,3,1,true,-DOOR_G/2,DOOR_G),stoneMat,0,2.2-wallDrop,0,g);   // lintel above door
// conical roof (stone shingle look) with a small overhang
add(new THREE.ConeGeometry(3.5,1.8,24,1,true),roofMat,0,3.3-wallDrop*.3,0,g);
// chimney stub + smoke
add(new THREE.CylinderGeometry(.22,.28,.8,8),stoneMat,.8,4.1,-.6,g);
addEmitter('smoke',...W2(.8,-.6),gy+4.5);

// ---------- floor platform (yurt pattern: floor at highest ground inside, skirt down to lowest) ----------
let fy=-99;
for(let dx=-R;dx<=R;dx+=.5)for(let dz=-R;dz<=R;dz+=.5)if(dx*dx+dz*dz<=R*R)fy=Math.max(fy,heightAt(RX+dx,RZ+dz),meshHeight(RX+dx,RZ+dz));
fy+=.04;const fl=fy-gy;   // floor level above the group origin (local y)
// skirt: cylinder from floor level down past the lowest ground under the rim
{const lo=Math.min(footY(RX,RZ,R,48),heightAt(...W2(0,R+.2)),heightAt(...W2(0,-R+.1)),heightAt(...W2(R-.1,0)),heightAt(...W2(-R+.1,0)))-gy-.1;
  onGround(add(new THREE.CylinderGeometry(R+.05,R+.05,fl-lo,32,1,true),woodDark,0,(fl+lo)/2,0,g),'base','refuge platform');}
// step at the door if the floor lies well above the ground outside
{const dp=W2(0,R+.5),rise=fy-Math.min(heightAt(dp[0],dp[1]),footY(dp[0],dp[1],.6));
  if(rise>.18)onGround(add(new THREE.BoxGeometry(1.05,rise,.5),woodDark,0,fl-rise/2,R+.35,g),'base','refuge step').castShadow=true;}

// ---------- interior (group `inner`, hidden beyond ~40 m) ----------
const inner=new THREE.Group();g.add(inner);
const ia=(geo,mat,x,y,z,rot=0,par=inner)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,fl+y,z);m.rotation.y=rot;m.receiveShadow=true;par.add(m);return m;};
const at=(th,rho)=>[Math.sin(th)*rho,Math.cos(th)*rho];
const ring=(lx,lz,r)=>{const p=W2(lx,lz);CIRCLES.push([p[0],p[1],r]);};

// timber lining on the inner wall (back-side cylinder, doorway left open)
ia(new THREE.CylinderGeometry(R-.05,R-.05,2.3,32,1,true,DOOR_G/2+.02,6.283-DOOR_G-.04),std(0xffffff,{map:woodTex,side:THREE.BackSide,roughness:.9}),0,1.15,0,0,g).castShadow=true;
// roof lining (back-side cone) with radial rafter poles
ia(new THREE.ConeGeometry(3.45,1.8,32,1,true),std(0x6e5a40,{side:THREE.BackSide,roughness:1}),0,3.3-fl-.05,0,0,g).castShadow=true;
{const n=20,raf=new THREE.InstancedMesh(new THREE.CylinderGeometry(.025,.03,1,5),woodDark,n);
  const M=new THREE.Matrix4(),q=new THREE.Quaternion(),a=new THREE.Vector3(),b=new THREE.Vector3(),d=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0),S2=new THREE.Vector3();
  const roofY=rho=>2.4+1.8*(1-rho/3.5);
  for(let i=0;i<n;i++){const th=i/n*6.283;
    a.set(Math.sin(th)*(R-.08),roofY(R-.08)-.1,Math.cos(th)*(R-.08));
    b.set(Math.sin(th)*.3,roofY(.3)-.1,Math.cos(th)*.3);
    d.subVectors(b,a);q.setFromUnitVectors(UP,d.clone().normalize());
    M.compose(a.clone().add(b).multiplyScalar(.5),q,S2.set(1,d.length(),1));raf.setMatrixAt(i,M);}
  raf.receiveShadow=true;inner.add(raf);}
// plank floor disk + rug
ia(new THREE.CircleGeometry(R,40).rotateX(-Math.PI/2),std(0xffffff,{map:plankTex,roughness:.9}),0,0,0);
plankTex.repeat.set(2.5,2.5);
ia(new THREE.PlaneGeometry(1.8,1.8).rotateX(-Math.PI/2),std(0xffffff,{map:rugTex,roughness:1}),0,.008,.3);

// ---------- central stone hearth with open fire ----------
for(let i=0;i<12;i++){const a=i/12*6.283,r=.14+hash(i,7.1)*.05;
  const m=ia(new THREE.DodecahedronGeometry(r,0),stoneMat,Math.cos(a)*.55,r*.5,Math.sin(a)*.55);
  m.rotation.set(hash(i,1.3)*3,hash(i,2.9)*3,0);}
for(let i=0;i<3;i++){const l=ia(new THREE.CylinderGeometry(.05,.07,.7,6),charMat,0,.12,0);l.rotation.set(1.25,i*2.1,0);}
ia(new THREE.CircleGeometry(.45,16).rotateX(-Math.PI/2),std(0x2a1d14,{emissive:0x5a1a04}),0,.012,0);
ring(0,0,.78);
// kettle on the stones
{const k=new THREE.Group();k.position.set(.45,fl+.2,.32);inner.add(k);
  [[new THREE.CylinderGeometry(.11,.15,.2,12),0,0,0],[new THREE.ConeGeometry(.11,.07,12),0,.135,0],[new THREE.CylinderGeometry(.018,.03,.18,6),.16,.03,0]].forEach(([geo,x,y,z])=>{
    const q=new THREE.Mesh(geo,ironMat);q.position.set(x,y,z);k.add(q);});
  k.children[2].rotation.z=-1;
  const hd=new THREE.Mesh(new THREE.TorusGeometry(.1,.008,4,12,Math.PI),ironMat);hd.position.y=.14;k.add(hd);}

// fire light, flames, crackle
const fp=W2(0,0);
const fireLight=new THREE.PointLight(0xff9a48,0,3.8,2);fireLight.castShadow=false;
fireLight.position.set(fp[0],fy+.8,fp[1]);scene.add(fireLight);
addEmitter('flame',fp[0],fy+.12,fp[1],{dry:true});
CRACKLE.push({x:fp[0],y:fy+.5,z:fp[1],r:10,v:.2});

// ---------- candles: wall shelf + table, one shared warm point light ----------
const candleMat=std(0xe8dcc0,{roughness:.8});
const flameMat=new THREE.MeshBasicMaterial({color:0xffd27a});
const candleAt=(lx,lz,ly)=>{   // candle mesh + tiny flame at local (lx,ly,lz) above floor
  ia(new THREE.CylinderGeometry(.025,.03,.12,8),candleMat,lx,ly+.06,lz);
  const f=new THREE.Mesh(new THREE.SphereGeometry(.018,6,6),flameMat);f.position.set(lx,ly+.14,lz);inner.add(f);};
// wall shelf (back wall, opposite the door) with two candles and a small lantern
{const [sx,sz]=at(Math.PI,R-.25);
  ia(new THREE.BoxGeometry(.7,.04,.22),woodDark,sx,1.3,sz,Math.PI);
  candleAt(sx-.2,sz,1.32);candleAt(sx+.2,sz,1.32);
  ia(new THREE.BoxGeometry(.12,.18,.12),std(0x2a2520,{emissive:0x3a2a10}),sx,1.43,sz,Math.PI);}
// candle on the table (placed below with the table)
// shared candle light: low intensity, short range, positioned between shelf and table
const candleLight=new THREE.PointLight(0xffc878,0,2.5,2);candleLight.castShadow=false;
{const p=W2(...at(Math.PI*.85,R-.5));candleLight.position.set(p[0],fy+1.4,p[1]);scene.add(candleLight);}

// ---------- benches with furs and cushions (left and right of the door) ----------
const bench=(th,fur,cush)=>{
  const [lx,lz]=at(th,R-.55),b=new THREE.Group();b.position.set(lx,fl,lz);b.rotation.y=th;inner.add(b);
  const box=(w,h,d,mat,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.receiveShadow=true;b.add(m);return m;};
  box(1.5,.35,.65,woodMat,0,.175,0);                                   // seat
  box(1.5,.4,.06,woodDark,0,.55,-.32);                                 // backboard against the wall
  box(1.42,.08,.58,std(0xffffff,{map:fur,roughness:1}),0,.39,0);      // fur on the seat
  cush.forEach((col,i)=>{const m=box(.38,.12,.28,std(col,{roughness:1}),-.45+i*.45,.47,.18);m.rotation.x=-.4;});
  for(const t of [-.55,.55]){const p=W2(lx+Math.cos(th)*t,lz-Math.sin(th)*t);CIRCLES.push([p[0],p[1],.35]);}};
bench(Math.PI*.5,FUR_BROWN,[0xa8321f,0xd8a23a]);
bench(Math.PI*1.5,FUR_CREAM,[0x2f4f7a,0xa8321f]);

// ---------- small table with kettle-side cup, a candle, and a bowl ----------
{const [tx,tz]=at(Math.PI*1.15,1.5);
  ia(new THREE.CylinderGeometry(.4,.4,.05,20),woodMat,tx,.32,tz);
  for(let i=0;i<3;i++){const a=i*2.094+.5;ia(new THREE.CylinderGeometry(.03,.03,.3,6),woodDark,tx+Math.cos(a)*.28,.15,tz+Math.sin(a)*.28);}
  candleAt(tx+.15,tz,.35);
  ia(new THREE.CylinderGeometry(.06,.05,.08,10),std(0x3d6aa8,{roughness:.35}),tx-.15,.39,tz+.1);   // cup
  ia(new THREE.SphereGeometry(.07,10,5,0,6.283,Math.PI/2,Math.PI/2),std(0x8a6a48,{roughness:.4,side:THREE.DoubleSide}),tx-.1,.37,tz-.15).rotation.x=Math.PI;   // bowl
  ring(tx,tz,.42);}

// ---------- wall hanging above the back bench ----------
{const [hx,hz]=at(Math.PI*1.5,R-.08);
  ia(new THREE.PlaneGeometry(.9,.7),std(0xffffff,{map:rugTex,roughness:1,side:THREE.DoubleSide}),hx,1.5,hz,Math.PI*1.5);}

// ---------- door frame + open door ----------
for(const x of [-.55,.55])ia(new THREE.BoxGeometry(.1,1.9,.12),woodDark,x,.95-fl,R-.02,0,g).castShadow=true;
ia(new THREE.BoxGeometry(1.22,.12,.14),woodDark,0,1.96-fl,R-.02,0,g).castShadow=true;
{const h=new THREE.Group();h.position.set(-.5,0,R+.06);h.rotation.y=-1.75;g.add(h);
  const d=new THREE.Mesh(new THREE.BoxGeometry(.95,1.8,.07),woodMat);d.position.set(.475,.9,0);d.castShadow=d.receiveShadow=true;h.add(d);
  const p=W2(-.58,R+.55);CIRCLES.push([p[0],p[1],.14]);}

// ---------- room registry: collision, floor, indoor, rain cover ----------
addRoom(RX,RZ,R,fy,doorDirX,doorDirZ,1.0,4.0);

// sitting spot for the VR view: by the fire, looking at it, near the left bench
const sp=W2(...at(Math.PI*.8,1.4));
export const REFUGE={x:RX,z:RZ,floorY:fy,fx:fp[0],fz:fp[1],sx:sp[0],sz:sp[1],light:fireLight,candleLight,inner};

// ---------- per-frame: fire + candle flicker, interior distance culling ----------
const _v=new THREE.Vector3();
export function updateRefuge(dt,env){
  camera.getWorldPosition(_v);
  inner.visible=Math.hypot(_v.x-RX,_v.z-RZ)<40;
  fireLight.intensity=(1.1+env.night*.9)*(.8+.2*Math.sin(state.T*11.3)*Math.sin(state.T*6.7+2)+.07*Math.random())*LI;
  candleLight.intensity=(.35+env.night*.5)*(.85+.15*Math.sin(state.T*13.7)*Math.sin(state.T*8.1+1)+.05*Math.random())*LI;
}
