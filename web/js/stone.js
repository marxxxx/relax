// Magic stone by the lake: walking up to it (first person, on foot, not in VR) opens a pop-up to set,
// change or delete the star greeting (stargreet.js); the text persists via save.js. Uses no rnd().
import * as THREE from './three.js';
import {scene} from './renderer.js';
import {std,weatherize} from './materials.js';
import {skyU} from './sky.js';
import {state} from './state.js';
import {player} from './controls.js';
import {setGreeting} from './stargreet.js';
import {add} from './cabin.js';
import {footY,onGround} from './world.js';
import {CIRCLES} from './collision.js';
import {$,hash,isMobile} from './util.js';
import {canvasTex,softDot} from './textures.js';
import {particles} from './particles.js';

export const STONE={x:17.5,z:-14.0};   // shore toward the clearing: above water, flat, tree-free (trees avoid LAKE.r*1.55)

// ---------- the obelisk: a tall, dark monolith with a glowing inscription and a crown of magic sparkles ----------
const H=3.15,B=.6,TOP=.34,TIP=.72,IY=1.95,ra=Math.atan2(-STONE.x,-STONE.z);   // face the clearing (origin)
const g0=footY(STONE.x,STONE.z,1.2,24)-.05;   // lowest rendered ground under the whole footprint
const ob=new THREE.Group();ob.position.set(STONE.x,g0,STONE.z);ob.rotation.y=ra;scene.add(ob);
function geo(v,f){const p=[];for(const t of f)for(const i of t)p.push(...v[i]);const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;}
function taper(b,t,h,y=0){const v=[[-b,y,b],[b,y,b],[b,y,-b],[-b,y,-b],[-t,y+h,t],[t,y+h,t],[t,y+h,-t],[-t,y+h,-t]];
  return geo(v,[[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7],[4,5,6],[4,6,7],[0,3,2],[0,2,1]]);}
function pyramid(b,h,y){const v=[[-b,y,b],[b,y,b],[b,y,-b],[-b,y,-b],[0,y+h,0]];
  return geo(v,[[0,1,4],[1,2,4],[2,3,4],[3,0,4],[0,3,2],[0,2,1]]);}
const rock=weatherize(std(0x353143,{flatShading:true,roughness:.88,metalness:.05,emissive:0x111022,emissiveIntensity:.35}),'rock');
const plinth=add(taper(.84,.84,.24),rock,0,0,0,ob),shaft=add(taper(B,TOP,H),rock,0,0,0,ob),tip=add(pyramid(TOP,TIP,H),rock,0,0,0,ob);
onGround(plinth,'base','magic stone plinth',.5);onGround(shaft,'base','magic stone',.5);CIRCLES.push([STONE.x,STONE.z,1.2]);
const crystalMat=new THREE.MeshBasicMaterial({color:0xa9d8ff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.14,0),crystalMat);crystal.position.y=H+TIP+.12;ob.add(crystal);

// canvas lettering keeps the inscription crisp without a font/geometry dependency; the plane follows the tapered front face
const inscriptionTex=canvasTex(1024,768,(g,w,h)=>{
  g.clearRect(0,0,w,h);g.textAlign='center';g.textBaseline='middle';g.shadowColor='#8bc8ff';g.shadowBlur=24;
  g.strokeStyle='rgba(164,190,255,.65)';g.lineWidth=3;g.beginPath();g.moveTo(w/2,72);g.lineTo(w/2+38,122);g.lineTo(w/2,172);g.lineTo(w/2-38,122);g.closePath();g.stroke();
  g.beginPath();g.moveTo(w/2,92);g.lineTo(w/2,152);g.moveTo(w/2-22,122);g.lineTo(w/2+22,122);g.stroke();
  g.font='600 128px "Trebuchet MS", Verdana, sans-serif';g.fillStyle='#c4e7ff';g.fillText('sternengruss',w/2,390,920);
  g.shadowBlur=8;g.fillStyle='rgba(255,255,255,.72)';g.fillText('sternengruss',w/2,390,920);
  g.shadowBlur=16;g.strokeStyle='rgba(167,146,255,.6)';g.lineWidth=2;g.beginPath();g.moveTo(150,520);g.lineTo(874,520);g.moveTo(240,550);g.lineTo(784,550);g.stroke();
  for(let i=0;i<7;i++){g.beginPath();g.arc(220+i*98,610,4+(i%2)*2,0,6.283);g.fillStyle=i%2?'#b9a7ff':'#a9e4ff';g.fill();}});
const inscriptionMat=new THREE.MeshBasicMaterial({map:inscriptionTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const inscription=new THREE.Mesh(new THREE.PlaneGeometry(.9,.675),inscriptionMat);inscription.name='inscription';inscription.userData.inscription='sternengruss';
inscription.position.set(0,IY,B-(B-TOP)*(IY/H)+.025);inscription.rotation.x=-Math.atan((B-TOP)/H);ob.add(inscription);
const haloMat=new THREE.SpriteMaterial({map:softDot,color:0x9bbcff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
const halo=new THREE.Sprite(haloMat);halo.position.y=H+TIP+.1;halo.scale.set(1.8,1.8,1);ob.add(halo);

// deterministic motes: no rnd(), so the seeded world layout is untouched
const sparkTex=canvasTex(64,64,(g,w)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,w);
  g.strokeStyle='rgba(255,255,255,.72)';g.lineWidth=1.5;g.beginPath();g.moveTo(32,3);g.lineTo(32,61);g.moveTo(3,32);g.lineTo(61,32);g.stroke();});
const SN=isMobile?36:72,sparkles=particles(SN,isMobile?.18:.25,{map:sparkTex,blending:THREE.AdditiveBlending,fog:false,opacity:.9});
sparkles.userData.magicSparkles=true;
const sparkData=[...Array(SN)].map((_,i)=>({a:hash(i*3.17,2.4)*6.283,r:.72+hash(i*4.31,7.2)*1.35,h:hash(i*2.73,4.8),p:hash(i*5.19,9.1)*20,v:.5+hash(i*7.77,1.3)}));

// ---------- the pop-up ----------
const box=$('greet'),inp=$('greetInput'),yes=$('greetYes'),no=$('greetNo'),del=$('greetDel');
let open=false,armed=true;
function show(){open=true;state.uiOpen=true;inp.value=state.greet;del.classList.toggle('gone',!state.greet);
  box.classList.remove('gone');yes.disabled=!inp.value.trim();inp.focus();}
function hide(){open=false;state.uiOpen=false;box.classList.add('gone');inp.blur();}   // blur: no focus/soft keyboard left in the hidden field
inp.addEventListener('input',()=>{yes.disabled=!inp.value.trim();});
yes.addEventListener('click',()=>{const t=inp.value.trim();if(t){setGreeting(t);hide();}});
no.addEventListener('click',hide);
del.addEventListener('click',()=>{setGreeting('');hide();});
addEventListener('keydown',e=>{if(e.code==='Escape'&&open)hide();});

// ---------- per frame: inscription pulse + rising sparkles + proximity trigger (open within 2.5 m, re-arm past 3.5 m) ----------
export function updateStone(dt){
  const night=skyU.uStars.value,pulse=.5+.5*Math.sin(state.T*2.1);
  inscriptionMat.opacity=(.78+.18*pulse)*(.85+.15*night);crystalMat.opacity=.45+.45*pulse;
  haloMat.opacity=(.1+.22*pulse)*(.45+.55*night);halo.scale.set(1.55+.35*pulse,1.55+.35*pulse,1);
  const sp=sparkles.geometry.attributes.position,sc=sparkles.geometry.attributes.color;
  for(let i=0;i<SN;i++){const d=sparkData[i];d.h=(d.h+dt*(.035+.025*d.v))%1;
    const a=d.a+state.T*(.12+.08*d.v),r=d.r+Math.sin(state.T*1.7+d.p)*.12;
    sp.setXYZ(i,STONE.x+Math.cos(a)*r,g0+.18+d.h*(H+TIP+.5),STONE.z+Math.sin(a)*r);
    const tw=Math.pow(.5+.5*Math.sin(state.T*(2.2+d.v*2.8)+d.p),3),b=(.18+.95*tw)*(1-d.h*.55)*(.55+.45*night);
    sc.setXYZ(i,b*.55,b*.78,b*1.15);}
  sp.needsUpdate=sc.needsUpdate=true;
  const d=Math.hypot(player.x-STONE.x,player.z-STONE.z);
  if(d>3.5)armed=true;
  const eligible=state.mode==='fp'&&!state.xr&&!state.rider;
  if(open&&!eligible)hide();
  if(!open&&armed&&eligible&&d<2.5){show();armed=false;}}
