// VR mode (WebXR) for phone-in-headset viewers (Cardboard): head rotation only, one button (tap).
// Look at walkable ground for 1.5 s (ring fills) or tap = jump there; look ahead / up + tap = next viewpoint; look at your feet for 1.5 s = menu (vrmenu.js). No post pass in VR (post.js useBuiltIn).
import * as THREE from './three.js';
import {$,clamp,isMobile} from './util.js';
import {renderer,scene,camera,rig} from './renderer.js';
import {skyU} from './sky.js';
import {grassMat} from './grass.js';
import {useBuiltIn} from './post.js';
import {player,setMode,vrIn,rideCtl} from './controls.js';
import {rideKind,kindOn} from './animals.js';
import {blocked,floorAt} from './collision.js';
import {SEA,FIRE,LAKE,GULLY,SUMMITS,coastEdge,heightAt} from './world.js';
import {BALC,UF} from './house.js';
import {FPX,FPZ} from './interior.js';
import {soundIsOn} from './audio.js';
import {YURT} from './valley.js';
import {REFUGE} from './refuge.js';
import {state} from './state.js';
import {mkDwell,dwell,disarm} from './dwell.js';
import {FEET_Y,mkFeet,feet} from './gazemenu.js';
import {MENU,openMenu,closeMenu,updateMenu,menuTap,menuHooks} from './vrmenu.js';

const EYE=1.62,MAXT=30,FADE=.2;   // 'local' reference space: its origin is the head at session start
const btn=$('vrBtn');
let session=null,ryaw=0;           // rig yaw: turns the headset's "forward" onto the world

// ---------- viewpoints: [name, x, z, look-at x, look-at z, storey hint y] ----------
const VIEWS=[
  ['Veranda',.5,4.6,5.5,14],
  ['Lagerfeuer',3,9.8,FIRE.x,FIRE.z],
  ['Seeufer',LAKE.x-12,LAKE.z+12,LAKE.x+6,LAKE.z-6],
  ['Gipfel',SUMMITS[0][0],SUMMITS[0][1],0,0],
  ['Jurten am Fluss',507,13.5,478,40],   // west bank of the main river beside the yurt camp (valley.js CAMP): river left, yurts right; a spot clear of the tall plain grass
  ['Jurte',YURT.sx,YURT.sz,YURT.fx,YURT.fz,YURT.floorY],   // inside the open yurt (valley.js), by the fire
  ['Berghütte',REFUGE.sx,REFUGE.sz,REFUGE.fx,REFUGE.fz,REFUGE.floorY],   // inside the mountain refuge (refuge.js), by the fire
  ['Klippe',coastEdge(-6)+4,-6,coastEdge(-6)-100,-6],
  ['Strand',GULLY[4][0]-4,GULLY[4][1],-300,GULLY[4][1]],
  ['Balkon',(BALC.x0+BALC.x1)/2,0,-100,0,UF],
  ['Stube',-1.5,.6,FPX,FPZ],
];
let vi=-1;
const flatAt=(x,z,y)=>Math.abs(floorAt(x+.4,z,y)-floorAt(x-.4,z,y))+Math.abs(floorAt(x,z+.4,y)-floorAt(x,z-.4,y))<.9;
const okAt=(x,z,y)=>y>SEA+.25&&!blocked(x,z,y)&&flatAt(x,z,y);
// nearest free spot around (x,z), rings of .5 m
function spot(x,z,y0){
  for(let ring=0;ring<=8;ring++){const n=ring?8*ring:1;
    for(let k=0;k<n;k++){const a=k/n*6.283,xx=x+Math.cos(a)*ring*.5,zz=z+Math.sin(a)*ring*.5,y=floorAt(xx,zz,y0);
      if(okAt(xx,zz,y))return [xx,zz,y];}}
  return null;}

// ---------- gaze helpers: centre dot, target ring, fade sphere, text label ----------
// comfort: the dot sits at the depth you look at (a fixed 1 m dot over far scenery means double vision / refocusing),
// the label stands in the world and only follows the head after a bigger turn (head-locked text is tiring)
const mk=(geo,col,o,parent)=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:o,depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
  m.renderOrder=990;m.frustumCulled=false;m.visible=false;parent.add(m);return m;};
const dot=mk(new THREE.CircleGeometry(.007,12),0xffffff,.75,camera);dot.position.z=-1;let dotD=1;   // radius .007 at 1 m, scaled with the distance
const ring=mk(new THREE.RingGeometry(.17,.25,32).rotateX(-Math.PI/2),0xffffff,.85,scene);
// fill arc over the ring: clockwise from the far side (as seen by the viewer) up to uP = dwell progress
const fill=new THREE.Mesh(new THREE.RingGeometry(.17,.25,48).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:{uP:{value:0},uCol:{value:new THREE.Color(0xffffff)}},
  vertexShader:'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform float uP;uniform vec3 uCol;varying vec2 vP;void main(){if(fract(atan(vP.x,-vP.y)/6.2832+1.0)>uP)discard;gl_FragColor=vec4(uCol,.95);}',
  transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
fill.renderOrder=991;fill.frustumCulled=false;fill.visible=false;scene.add(fill);const dw=mkDwell();let px=0,pz=0;
const veil=mk(new THREE.SphereGeometry(.25,16,8),0x000000,0,camera);veil.material.side=THREE.BackSide;veil.renderOrder=1000;
const lc=document.createElement('canvas');lc.width=1024;lc.height=256;const lx=lc.getContext('2d');
const ltex=new THREE.CanvasTexture(lc);ltex.colorSpace=THREE.SRGBColorSpace;
const label=mk(new THREE.PlaneGeometry(1.6,.4),0xffffff,1,scene);label.material.map=ltex;
export const HUD={dot,ring,fill,label};
let lText=null,msgT=0,lYaw=0,lFollow=false,lSnap=true;
function say(t,dur){if(msgT<=0)lSnap=true;msgT=dur;if(t===lText)return;lText=t;
  const L=t.split('\n');lx.clearRect(0,0,1024,256);lx.font='600 46px Karla, system-ui, sans-serif';
  const w=Math.min(1016,Math.max(...L.map(s=>lx.measureText(s).width))+72),h=L.length*62+40,y0=(256-h)/2;
  lx.fillStyle='rgba(16,20,19,.7)';lx.beginPath();lx.roundRect?lx.roundRect(512-w/2,y0,w,h,32):lx.rect(512-w/2,y0,w,h);lx.fill();
  lx.fillStyle='#f3efe4';lx.textAlign='center';lx.textBaseline='middle';L.forEach((s,i)=>lx.fillText(s,512,y0+20+31+i*62));
  ltex.needsUpdate=true;}

// ---------- teleport with a short fade to black ----------
let fade=0,fd=0,pend=null;
const eul=new THREE.Euler();
const headYaw=()=>eul.setFromQuaternion(camera.quaternion,'YXZ').y;   // head yaw inside the rig
function go(p,yaw,name){if(fd>0)return;pend={p,yaw,name};fd=1;}
function fadeTo(fn){if(fd>0)return;pend={fn};fd=1;}   // anything else that should happen at black (ride start / end)
function arrive(){const {p,yaw,name,fn}=pend;pend=null;if(fn)return fn();player.x=p[0];player.z=p[1];player.y=p[2];
  if(yaw!==undefined)ryaw=yaw-headYaw();   // face the view's subject from wherever the head points now
  if(name)say(name,3);}
function nextView(){for(let i=0;i<VIEWS.length;i++){vi=(vi+1)%VIEWS.length;const v=VIEWS[vi],p=spot(v[1],v[2],v[5]||0);
  if(p)return go(p,Math.atan2(p[0]-v[3],p[1]-v[4]),v[0]);}}

// ---------- gaze ray against the floor (terrain, storeys) ----------
const eye=new THREE.Vector3(),dir=new THREE.Vector3(),hit=new THREE.Vector3();
let aim=0;   // 0 nothing (sky / far), 1 free ground, 2 ground but not walkable
function gaze(y0=player.y){camera.getWorldPosition(eye);camera.getWorldDirection(dir);   // y0: storey hint for floorAt
  if(dir.y>-.06)return 0;
  const fl=t=>eye.y+dir.y*t-floorAt(eye.x+dir.x*t,eye.z+dir.z*t,y0);
  let a=0,t=.3;
  while(fl(t)>0){a=t;t+=.25+t*.05;if(t>MAXT)return 0;}
  for(let i=0;i<6;i++){const m=(a+t)/2;if(fl(m)>0)a=m;else t=m;}
  hit.set(eye.x+dir.x*t,0,eye.z+dir.z*t);hit.y=floorAt(hit.x,hit.z,y0);
  return okAt(hit.x,hit.z,hit.y)?1:2;}
export function onSelect(){if(fd)return;   // also the debug handle's vrTap()
  if(MENU.open){menuTap();return;}
  if(inF)return;   // looking at your feet: neither a jump nor the next viewpoint
  if(state.rider){rideTap();return;}
  if(aim===1){go([hit.x,hit.z,hit.y]);disarm(dw);}
  else if(aim===0)nextView();}

// ---------- adaptive quality: phone GPUs drop frames in dense spots, and in a headset every dropped frame is felt ----------
// levels: 0 full · 1 sun shadow map every 2nd frame · 2 + grass beyond GR m hidden, sky clouds 3 octaves · 3 shadow maps every 6th frame
// (never shadowMap.enabled: toggling it recompiles every material). Intervals come from the frame timestamps (vsync-aligned in XR); a frame
// is slow at >1.5x the refresh period, estimated as the median of recent intervals snapped to a display rate (robust to stray short ones).
const SHI=[1,2,2,6],GR=25;let grass=null,shN=0,gT=0;
function cullGrass(on){if(!grass){grass=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.material===grassMat)grass.push(o);});}
  for(const m of grass){const b=m.boundingSphere;   // world bounds of the cell (chunkInstances)
    m.visible=!on||Math.hypot(b.center.x-rig.position.x,b.center.z-rig.position.z)-b.radius<GR;}}   // rig: the eye, also while riding
export const VQ={level:0,fps:0,set(l){l=clamp(l|0,0,3);VQ.level=l;shN=0;
  renderer.shadowMap.autoUpdate=!(state.xr&&l>0);skyU.uOct.value=l>=2?3:5;cullGrass(l>=2);}};
let fT=0,lastF=0,per=1000/60,hold=2,win=0,nF=0,nSlow=0,slowW=0,cleanW=0,downT=0,blockL=-1,blockT=0;const ivs=[],RATES=[120,90,72,60].map(r=>1000/r);
export const frameAt=t=>{fT=t;};   // main.js: the animation loop's timestamp
function period(){const a=ivs.slice().sort((x,y)=>x-y),m=a[a.length>>1];return m>=RATES[3]?RATES[3]:RATES.reduce((b,r)=>Math.abs(r-m)<Math.abs(b-m)?r:b);}
function adapt(dt){const now=fT||performance.now(),ms=now-lastF;lastF=now;
  if(VQ.level>0&&++shN>=SHI[VQ.level]){shN=0;renderer.shadowMap.needsUpdate=true;}
  if(VQ.level>=2&&(gT+=dt)>.5){gT=0;cullGrass(true);}
  if(ms>250||fd){hold=Math.max(hold,.5);return;}   // hitch or teleport fade: not a measure of the steady load
  if(ms>1){ivs.push(ms);if(ivs.length>90)ivs.shift();}if((hold-=ms/1000)>0)return;
  win+=ms;nF++;if(ms>per*1.5)nSlow++;
  if(win<1000)return;
  const s=win/1000;VQ.fps=Math.round(nF/s);downT-=s;blockT-=s;per=period();
  if(nSlow>=3){cleanW=0;if(++slowW>=2&&VQ.level<3){slowW=0;
      if(downT>0){blockL=VQ.level;blockT=30;}   // just stepped down to this level and it is slow again: stay above it for a while
      VQ.set(VQ.level+1);hold=1.5;}}
  else{slowW=0;if(nSlow<=1&&++cleanW>=8&&VQ.level>0&&!(blockT>0&&VQ.level-1<=blockL)){cleanW=0;downT=5;VQ.set(VQ.level-1);hold=1.5;}}
  if(window.__lichtung?.vrStats&&(msgT<=0||lText.startsWith('fps')))say('fps '+VQ.fps+' · Stufe '+VQ.level,1.2);
  win=nF=nSlow=0;}

// ---------- feet look -> menu: an amber ring at your feet fills (gazemenu.js feet()); while it runs, no teleport ----------
const ft=mkFeet(),FEET_COL=0xffb347;let inF=false,fYaw=0,menuT=0;

// ---------- riding by gaze: the animal heads where you look, the rig sits at its eye (its yaw never follows the animal) ----------
// not a standing fox/deer: its eye sits ahead of its pivot, turning on the spot would swing the view with every look around.
// Tap: fox/deer stehen → gehen → rennen, bird/gull fast flight, dolphin leap. Input reaches animals.js through vrIn (moveAxes) and rideCtl.
const STANCE=['stehen','gehen','rennen'],HOW={land:'Blick lenkt · Tippen: stehen / gehen / rennen',fly:'Blick lenkt · Tippen: schneller',swim:'Blick lenkt · Tippen: Sprung'};
const DEAD=10*Math.PI/180,TURN=1.2,eyeP=new THREE.Vector3(),lastE=new THREE.Vector3();
let stance=0,fast=false,steer=false,rideA=null,ry=0,spd=0,ex=0,ez=0;
const kindOf=a=>a.home?'land':a.kind==='dolphin'?'swim':'fly';
function eyeOf(a){const an=a.anchor||a.g;an.updateWorldMatrix(true,false);return eyeP.copy(a.eyeOff).applyMatrix4(an.matrixWorld);}
function rideStart(){const a=rideA=state.rider,e=eyeOf(a);stance=0;fast=false;steer=false;rideCtl.pitch=0;vrIn.on=true;vrIn.f=0;vrIn.run=false;
  ry=kindOf(a)==='swim'?SEA+.12:e.y;ex=e.x;ez=e.z;lastE.copy(e);spd=0;disarm(dw);}
function rideEnd(){rideA=null;vrIn.on=false;vrIn.f=0;vrIn.run=false;vig.visible=false;disarm(dw);}
// nearest walkable ground: rings of 3 m out to 150 m (dolphins swim 30–50 m off the beach, birds fly anywhere), then spot() for the exact place
function footAt(p){for(let r=0;r<=150;r+=3){const n=Math.max(1,Math.ceil(6.283*r/3));
  for(let k=0;k<n;k++){const a=k/n*6.283,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,y=floorAt(x,z);
    if(okAt(x,z,y)){const s=spot(x,z,y)||[x,z,y];player.x=s[0];player.z=s[1];player.y=s[2];return;}}}
  player.x=0;player.z=8.5;player.y=floorAt(0,8.5);}   // nothing walkable in reach: the porch
menuHooks.riding=()=>state.rider?state.rider.kind:null;menuHooks.kindOn=kindOn;
menuHooks.ride=id=>fadeTo(()=>{rideKind(id);if(!state.rider)return;rideStart();say(HOW[kindOf(state.rider)],4);});
menuHooks.dismount=()=>fadeTo(()=>{if(state.rider)footAt(eyeOf(state.rider));state.rider=null;rideEnd();});
function rideTap(){const k=kindOf(state.rider);
  if(k==='land'){stance=(stance+1)%3;say(STANCE[stance],1.2);}
  else if(k==='fly'){fast=!fast;say(fast?'schnell':'gemächlich',1.2);}
  else rideCtl.jump=true;}
// comfort: edges dim with the ridden animal's speed (a head-locked radial gradient in front of the eyes)
const vc=document.createElement('canvas');vc.width=vc.height=256;{const g=vc.getContext('2d'),gr=g.createRadialGradient(128,128,52,128,128,128);
  gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=gr;g.fillRect(0,0,256,256);}
const vig=mk(new THREE.PlaneGeometry(1,1),0xffffff,0,camera);vig.material.map=new THREE.CanvasTexture(vc);vig.position.z=-.3;vig.renderOrder=989;
// rig at the animal's eye: x/z exact, height smoothed (no gait bob) and never under the ground or the water; the dolphin's eye stays at the surface during a leap
function rideCam(dt){const r=state.rider,e=eyeOf(r);lastE.copy(e);
  ry+=((kindOf(r)==='swim'?SEA+.12:e.y)-ry)*Math.min(1,dt*4);ry=Math.max(ry,Math.max(heightAt(e.x,e.z),SEA)+.15);
  if(dt>0){spd+=(Math.hypot(e.x-ex,e.z-ez)/dt-spd)*Math.min(1,dt*3);ex=e.x;ez=e.z;}
  rig.position.set(e.x,ry,e.z);vig.visible=spd>.3;vig.material.opacity=.55*clamp(spd/5,0,1);}
// input for the next updateAnimals: turn toward the gaze yaw (start beyond DEAD, stop within 2°), flight pitch from the head; frozen while the menu is open
function rideInput(dt){const r=state.rider,k=kindOf(r),free=!MENU.open,moving=k==='land'?stance>0:!r.jump;   // a leaping dolphin doesn't consume rideCtl.turn: it would land as one heading jump
  const d=Math.atan2(Math.sin(ryaw+headYaw()-Math.PI-r.g.rotation.y),Math.cos(ryaw+headYaw()-Math.PI-r.g.rotation.y));
  if(Math.abs(d)>DEAD)steer=true;else if(Math.abs(d)<.035)steer=false;
  if(free&&moving&&steer)rideCtl.turn+=clamp(d*1.5,-TURN,TURN)*dt;
  if(k==='fly')rideCtl.pitch+=((free?clamp(Math.asin(clamp(dir.y,-1,1)),-.6,.6):0)-rideCtl.pitch)*Math.min(1,dt*3);
  vrIn.f=k==='swim'?1:k==='land'&&free&&stance>0?1:0;vrIn.run=k==='land'?stance===2:k==='fly'&&fast;}

// ---------- per frame (after updateCamera: the rig follows the player) ----------
export function updateXR(dt){
  if(!state.xr)return;
  if(fd){fade=clamp(fade+fd*dt/FADE,0,1);if(fd>0&&fade>=1){if(pend)arrive();fd=-1;}else if(fd<0&&fade<=0)fd=0;}
  if(rideA&&state.rider!==rideA){if(state.rider)rideStart();else{footAt(lastE);rideEnd();fade=1;fd=-1;pend=null;}}   // the ridden animal vanished (slider, gulls in a storm): on foot near it, from black as with Absteigen
  const rd=state.rider;
  if(rd)rideCam(dt);else rig.position.set(player.x,player.y+EYE,player.z);rig.rotation.y=ryaw;
  player.yaw=ryaw+headYaw();   // keyboard walking (Bluetooth) follows the gaze
  camera.getWorldPosition(eye);camera.getWorldDirection(dir);   // also during the fade: the disarmed dwell still tracks the head
  const f0=inF;inF=!fd&&dir.y<FEET_Y;if(inF&&!f0)fYaw=headYaw();
  if(feet(ft,fd?0:dir.y,dt)){if(MENU.open)closeMenu();else{openMenu(fYaw);msgT=0;}inF=false;}
  const mo=MENU.open;menuT=fd?0:updateMenu(dt,eye,dir);if(mo&&!MENU.open)disarm(dw);   // just closed: no teleport dwell on the ground behind the panel until the head moved
  if(rd)rideInput(dt);
  aim=fd||MENU.open||(rd&&!inF)?0:gaze(rd?rd.g.position.y:player.y);   // riding: the ground only matters for the feet ring
  if(inF&&!aim)hit.copy(eye).addScaledVector(dir,2);   // feet look high above the ground (riding a bird): the ring floats 2 m ahead
  const fa=inF?1:aim;if(inF)aim=0;
  // no dwell while walking (keyboard) or reading the label (2.2 m ahead, .45 m down ≈ pitch -.2): neither is an intent to jump
  const mv=Math.abs(player.x-px)+Math.abs(player.z-pz)>1e-4,ly=player.yaw-lYaw;px=player.x;pz=player.z;
  const onL=label.visible&&Math.abs(Math.atan2(Math.sin(ly),Math.cos(ly)))<.4&&Math.abs(Math.asin(dir.y)+.2)<.13;
  if(dwell(dw,aim===1&&!mv&&!onL,dir,dt))go([hit.x,hit.z,hit.y]);
  ring.visible=fa>0;fill.visible=inF?ft.p>0:aim===1&&dw.p>0;
  if(fa){ring.position.set(hit.x,hit.y+.04,hit.z);ring.scale.setScalar(1+eye.distanceTo(hit)*.04);
    ring.material.color.setHex(inF?FEET_COL:aim===1?0xffffff:0xff6a55);ring.material.opacity=inF||aim===1?(fill.visible?.35:.85):.5;}
  if(fill.visible){const a=inF?dir:dw.a;fill.position.copy(ring.position);fill.scale.copy(ring.scale);fill.rotation.y=Math.atan2(-a.x,-a.z);
    fill.material.uniforms.uP.value=inF?ft.p:dw.p;fill.material.uniforms.uCol.value.setHex(inF?FEET_COL:0xffffff);}
  veil.visible=fade>0;veil.material.opacity=fade;
  dotD+=((menuT||(fa?eye.distanceTo(hit):8))-dotD)*Math.min(1,dt*10);dot.position.z=-dotD;dot.scale.setScalar(dotD);
  msgT-=dt;label.visible=msgT>0;dot.visible=true;
  if(label.visible){const hy=ryaw+headYaw(),dy=Math.atan2(Math.sin(hy-lYaw),Math.cos(hy-lYaw));camera.getWorldPosition(eye);
    if(lSnap){lSnap=false;lYaw=hy;}else{if(Math.abs(dy)>.45)lFollow=true;if(lFollow){lYaw+=dy*Math.min(1,dt*3);if(Math.abs(dy)<.05)lFollow=false;}}
    label.position.set(eye.x-Math.sin(lYaw)*2.2,eye.y-.45,eye.z-Math.cos(lYaw)*2.2);label.lookAt(eye.x,eye.y-.45,eye.z);}
  adapt(dt);
}

// ---------- session ----------
function enter(){
  if(state.mode!=='fp')setMode('fp');state.watch=null;   // a ride on the desktop goes on in VR
  ryaw=state.rider?state.rider.g.rotation.y+Math.PI:player.yaw;rig.add(camera);camera.position.set(0,0,0);camera.rotation.set(0,0,0);
  state.xr=true;useBuiltIn(true);renderer.compile(scene,camera);   // all programs now, not as hitches in the headset
  fade=1;fd=-1;say('Boden anschauen: Sprung · Füße anschauen: Menü\nGeradeaus schauen + tippen: nächster Ort',8);
  lastF=fT||performance.now();ivs.length=0;per=1000/60;hold=2;win=nF=nSlow=slowW=cleanW=0;downT=blockT=0;blockL=-1;VQ.set(0);
  if(state.rider)rideStart();
  btn.textContent='VR beenden';}
function leave(){
  player.yaw=ryaw+headYaw();player.pitch=0;rig.remove(camera);
  state.xr=false;session=null;useBuiltIn(false);renderer.xr.enabled=false;VQ.set(0);
  closeMenu();Object.assign(ft,mkFeet());inF=false;rideA=null;vrIn.on=false;vig.visible=false;   // a ride goes on with the desktop ride camera
  for(const m of [dot,ring,fill,veil,label])m.visible=false;fade=fd=0;pend=null;msgT=0;Object.assign(dw,mkDwell());   // msgT: a message still running would keep the old label spot on re-entry
  btn.textContent='VR';dispatchEvent(new Event('resize'));}
export function vrSim(on){if(on&&!state.xr)enter();else if(!on&&state.xr&&!session)leave();}   // debug handle: VR mode without a WebXR session (set camera.rotation = the head pose)
renderer.xr.addEventListener('sessionstart',enter);
renderer.xr.addEventListener('sessionend',leave);

if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{btn.hidden=!ok;},()=>{});
btn.addEventListener('click',()=>{
  if(session){session.end();return;}
  if(!soundIsOn())$('soundBtn').click();   // no way to switch sound on inside the headset
  navigator.xr.requestSession('immersive-vr').then(s=>{session=s;s.addEventListener('select',onSelect);
    renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(isMobile?.85:1);
    renderer.xr.setFoveation(0);   // three 0.187 sets maximum fixed foveation (blurry edges where the browser supports it); r128 left it off
    return renderer.xr.setSession(s);})   // MSAA for the XR layer: requested at renderer creation (renderer.js)
  .catch(e=>{console.warn('VR:',e);session=null;renderer.xr.enabled=false;
    const h=$('hint');h.textContent='VR konnte nicht gestartet werden.';h.classList.remove('gone');setTimeout(()=>h.classList.add('gone'),4000);});
});
