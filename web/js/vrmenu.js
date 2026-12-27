// VR menu: weather, aurora and animals on one canvas panel, opened by the feet look (xr.js). Gaze dwell (PICK_T) or tap picks a button.
// The panel hangs in the rig (it travels with you while riding, but never turns with the head); one canvas, redrawn only on change.
import * as THREE from './three.js';
import {rig} from './renderer.js';
import {state} from './state.js';
import {ITEMS,CW,CH,CLOSE,mkPick,pick,hitItem} from './gazemenu.js';

export const MENU={open:false};
// set by xr.js: start / end a ride, the ridden kind (id or null), whether a kind has a visible animal
export const menuHooks={ride:()=>{},dismount:()=>{},riding:()=>null,kindOn:()=>false};
const PW=1.5,PH=PW*CH/CW,D=1.8,DROP=.35;
const cv=document.createElement('canvas');cv.width=CW;cv.height=CH;const cx=cv.getContext('2d');
const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
const hud=o=>new THREE.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false,...o});
const panel=new THREE.Mesh(new THREE.PlaneGeometry(PW,PH),hud({map:tex}));
panel.name='vrmenu';panel.renderOrder=992;panel.frustumCulled=false;panel.visible=false;panel.rotation.order='YXZ';rig.add(panel);
const bar=new THREE.Mesh(new THREE.PlaneGeometry(1,1),hud({color:0xffb347,opacity:.95}));   // dwell progress under the hovered button
bar.renderOrder=993;bar.frustumCulled=false;bar.visible=false;panel.add(bar);
const ps=mkPick(),en=ITEMS.map(()=>true),key=ITEMS.map(()=>0);let hov=-2,dHov=-9,dW='',dRd=0,dA=null;   // en/key: preallocated (no per-frame garbage)

// ---------- drawing ----------
const rr=(x,y,w,h,r)=>{cx.beginPath();cx.roundRect?cx.roundRect(x,y,w,h,r):cx.rect(x,y,w,h);};
function enabled(){const rd=!!menuHooks.riding();for(let i=0;i<ITEMS.length;i++){const it=ITEMS[i];en[i]=it.type==='w'||it.type==='t'||it.id==='close'||(it.id==='off'?rd:menuHooks.kindOn(it.id));}return en;}
// redraw only when what it shows changes: the outlined button (none off the panel or in the gaps), the active weather, aurora, the ridden kind, the enabled set
function draw(en,force){const rd=menuHooks.riding(),h=hov>=0&&en[hov]?hov:-1;let ch=force||h!==dHov||state.wKey!==dW||state.aurora!==dA||rd!==dRd;
  for(let i=0;i<en.length;i++)if(key[i]!==+en[i]){key[i]=+en[i];ch=true;}
  if(!ch)return;dHov=h;dW=state.wKey;dRd=rd;dA=state.aurora;
  cx.clearRect(0,0,CW,CH);cx.fillStyle='rgba(16,20,19,.82)';rr(0,0,CW,CH,40);cx.fill();
  cx.textAlign='center';cx.textBaseline='middle';cx.fillStyle='#f3efe4';cx.font='700 46px Fraunces, Georgia, serif';cx.fillText('Menü',CW/2,50);
  ITEMS.forEach((it,i)=>{const on=it.type==='w'?state.wKey===it.id:it.type==='a'?rd===it.id:it.type==='t'&&state.aurora;
    cx.globalAlpha=en[i]?1:.35;cx.fillStyle=on?'#f3efe4':'rgba(243,239,228,.13)';rr(it.x,it.y,it.w,it.h,26);cx.fill();
    if(i===hov&&en[i]){cx.lineWidth=6;cx.strokeStyle='#ffb347';cx.stroke();}
    cx.fillStyle=on?'#101413':'#f3efe4';cx.font='600 38px Karla, system-ui, sans-serif';
    cx.fillText((it.icon?it.icon+' ':'')+it.label,it.x+it.w/2,it.y+it.h/2+2,it.w-16);});
  cx.globalAlpha=1;tex.needsUpdate=true;}

// ---------- open / close ----------
export function openMenu(yaw){   // yaw: head yaw inside the rig when the feet look started
  panel.position.set(-Math.sin(yaw)*D,-DROP,-Math.cos(yaw)*D);panel.rotation.set(-Math.atan2(DROP,D),yaw,0);
  Object.assign(ps,mkPick());hov=-2;draw(enabled(),true);MENU.open=panel.visible=true;}
export function closeMenu(){MENU.open=panel.visible=bar.visible=false;hov=-2;}
function act(i){const it=ITEMS[i];
  if(it.type==='w'){state.wKey=it.id;if(it.id==='gewitter')state.nextBolt=state.T+2.5;}   // as the panel chips (ui.js)
  else if(it.type==='a')menuHooks.ride(it.id);
  else if(it.type==='t'){state.aurora=!state.aurora;bar.visible=false;draw(enabled(),true);return;}   // keep the menu open so the switch state stays visible
  else if(it.id==='off')menuHooks.dismount();
  closeMenu();}

// ---------- per frame: gaze ray (world) -> panel plane -> button; returns the distance to the panel when the gaze is on it, else 0 ----------
const _m=new THREE.Matrix4(),_o=new THREE.Vector3(),_d=new THREE.Vector3();
export function updateMenu(dt,eye,dir){if(!MENU.open)return 0;
  panel.updateWorldMatrix(true,false);_m.copy(panel.matrixWorld).invert();
  _o.copy(eye).applyMatrix4(_m);_d.copy(dir).transformDirection(_m);
  let i=-2,t=0;
  if(_d.z<-1e-4){t=-_o.z/_d.z;const u=(_o.x+_d.x*t)/PW+.5,v=.5-(_o.y+_d.y*t)/PH;if(t>0&&u>=0&&u<=1&&v>=0&&v<=1)i=hitItem(u,v);else t=0;}
  hov=i;enabled();draw(en);
  const r=pick(ps,i,i>=0&&en[i],dt);
  if(r===CLOSE){closeMenu();return 0;}
  if(r>=0){act(r);return 0;}
  bar.visible=i>=0&&ps.p>0;
  if(bar.visible){const it=ITEMS[i],w=it.w/CW*PW*ps.p;bar.scale.set(w,.014,1);bar.position.set((it.x/CW-.5)*PW+w/2,(.5-(it.y+it.h-12)/CH)*PH,.002);}
  return t;}
export function menuTap(){if(!MENU.open)return false;enabled();if(hov>=0&&en[hov])act(hov);return true;}   // open menu: a tap is always the menu's
