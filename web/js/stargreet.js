// Star greeting: when a text is set (state.greet, via the magic stone in stone.js), stars fly in at night and spell it
// (one auto-fit line) toward the start view; they twinkle, flash, breathe, a glitter wave sweeps through, shooting stars
// cross (only while a greeting is formed); at dawn they drift back out. setGreeting(text) rebuilds the star targets,
// empty text = no greeting. Uses no rnd().
import * as THREE from './three.js';
import {scene} from './renderer.js';
import {WU} from './materials.js';
import {skyU,sky} from './sky.js';
import {state} from './state.js';
import {hash,isMobile,smooth} from './util.js';

// ---------- layout: text sampled from a canvas into tangent-plane coords around the centre direction C ----------
const AZ=.95,EL=.2;   // centre direction: where the start view looks (controls.js az), ~11° up: the block spans ~4..19°
const C=new THREE.Vector3(-Math.sin(AZ)*Math.cos(EL),Math.sin(EL),-Math.cos(AZ)*Math.cos(EL)).normalize();
const RV=new THREE.Vector3().crossVectors(C,new THREE.Vector3(0,1,0)).normalize(),UV=new THREE.Vector3().crossVectors(RV,C);
const F1=150,F2=240,B1=170,B2=420,FONT=f=>`bold ${f}px 'Trebuchet MS', Verdana, 'DejaVu Sans', sans-serif`;   // F2/B2 keep the canvas mapping of the old two-line block
const cv=document.createElement('canvas');cv.width=2048;cv.height=640;
const g=cv.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.textBaseline='alphabetic';
const TOP=B1-F1*.75,BOT=B2+F2*.22,K=.26/(BOT-TOP),CX=cv.width/2,CY=(TOP+BOT)/2;   // whole block .26 tangent units (~15°) tall
const toT=(x,y)=>[(x-CX)*K,-(y-CY)*K];
let px;   // canvas pixels of the current text, re-read on every build

const T=[],S=[],P=[];   // target xy, start xy, (seed, kind, lag, u)
const GH=2;   // ghost copies per star: glitter trail while flying
let n=0,nText=0,pendingClear=false;
function star(tx,ty,i){const s=hash(i*.731,.5);
  const a=hash(i*1.37,7.7)*6.283,r=.5+hash(i*2.11,3.3)*1.1,sx=Math.cos(a)*r*1.3,sy=.15+Math.abs(Math.sin(a))*r*.55;   // start: scattered over the sky, above the horizon
  const u=(tx/.9+.5)*.7;   // assembly order: left to right
  for(let l=0;l<=GH;l++){T.push(tx,ty);S.push(sx,sy);P.push(s,0,l,u);}}
function sample(y0,y1,step){
  for(let y=y0;y<y1;y+=step)for(let x=0;x<cv.width;x+=step){
    const jx=x+(hash(x*.13,y*.71)-.5)*step*.7,jy=y+(hash(x*.57,y*.29)-.5)*step*.7,X=Math.round(jx),Y=Math.round(jy);
    if(X<0||Y<0||X>=cv.width||Y>=cv.height||px[(Y*cv.width+X)*4+3]<128)continue;
    const [tx,ty]=toT(jx,jy);star(tx,ty,n++);}}
const ST=(isMobile?1.35:1)*.006/K;   // sample step in canvas px
const MET=isMobile?2:3,MK=16;   // shooting stars x trail points

const geo=new THREE.BufferGeometry();
// rebuild the star targets from a text: one line, auto-fit into max 1700 canvas px (font shrunk, floored at 60 px),
// drawn at the old line-1 baseline; empty text = no text stars (meteors only). Refills all attributes (position sets the draw count).
function buildGreeting(text){
  T.length=S.length=P.length=0;n=0;
  g.clearRect(0,0,cv.width,cv.height);
  if(text){g.font=FONT(F1);const w=g.measureText(text).width,F=Math.max(60,Math.min(F1,F1*1700/w));
    g.font=FONT(F);const wF=g.measureText(text).width;g.fillText(text,(cv.width-wF)/2,B1);}
  px=g.getImageData(0,0,cv.width,cv.height).data;
  if(text)sample(0,cv.height,ST);
  for(let m=0;m<MET;m++)for(let k=0;k<MK;k++){T.push(0,0);S.push(0,0);P.push(m/MET+.13,3,k/MK,0);}
  geo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(T.length/2*3),3));   // unused: the shader places every point
  geo.setAttribute('aT',new THREE.Float32BufferAttribute(T,2));geo.setAttribute('aS',new THREE.Float32BufferAttribute(S,2));
  geo.setAttribute('aP',new THREE.Float32BufferAttribute(P,4));
  nText=n;}
buildGreeting('');   // start without a greeting

// ---------- shader ----------
const U={uTime:WU.uTime,uForm:{value:0},uVis:{value:0},uViewH:{value:1000},uC:{value:C},uR:{value:RV},uU:{value:UV}};
const mat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec2 aT,aS;attribute vec4 aP;
  uniform float uTime,uForm,uVis,uViewH;uniform vec3 uC,uR,uU;
  varying vec3 vCol;varying float vB,vRot,vRay;
  vec3 pal(float h){h=fract(h)*4.0;vec3 a=vec3(1.0,0.96,0.88),b=vec3(1.0,0.75,0.3),c=vec3(0.55,0.78,1.0),d=vec3(1.0,0.55,0.85);
    return h<1.0?mix(a,b,h):h<2.0?mix(b,c,h-1.0):h<3.0?mix(c,d,h-2.0):mix(d,a,h-3.0);}
  void main(){
    float seed=aP.x,kind=aP.y,lag=aP.z,u=aP.w,sz,b;vec2 p;vRot=0.0;vRay=0.35;
    float wpos=mod(uTime,7.0)/7.0*2.2-1.1,wave=0.0;   // glitter wave sweeping left to right
    if(kind>2.5){   // shooting star: head + fading trail, one pass per period
      float per=6.0+seed*7.0,tt=uTime+seed*37.0,cy=floor(tt/per),a=mod(tt,per)/1.3,h1=fract(sin(cy*12.9898+seed*78.233)*43758.5453),h2=fract(sin(cy*39.347+seed*11.135)*24634.635);
      float dx=h1<0.5?1.0:-1.0;vec2 st=vec2(-dx*(0.2+0.35*h2),0.14+0.1*h1),dir=normalize(vec2(dx,-0.3-0.25*h2));
      float s=a-lag*0.16;p=st+dir*0.6*s;
      b=step(0.0,s)*step(a,1.0)*sin(3.14159*clamp(a,0.0,1.0))*pow(1.0-lag,1.6)*2.4*smoothstep(0.6,1.0,uForm);
      sz=0.016*(1.0-lag*0.6);vCol=mix(vec3(1.0,0.95,0.8),vec3(0.5,0.7,1.0),lag);vRay=lag<0.01?0.5:0.0;
    }else{
      float d=u*0.62+seed*0.08,pp=clamp((uForm-d)/0.3,0.0,1.0),pl=clamp(pp-lag*0.06,0.0,1.0),e=1.0-pow(1.0-pl,3.0);
      float ang=(1.0-e)*(seed-0.5)*8.0,ca=cos(ang),sa=sin(ang);
      p=aT+mat2(ca,sa,-sa,ca)*(aS-aT)*(1.0-e);   // spiral in
      p.y+=sin(uTime*0.9+aT.x*5.0)*0.01*e;   // breathing wave
      p+=vec2(sin(uTime*1.3+seed*40.0),cos(uTime*1.1+seed*31.0))*0.0012*e;
      float set=smoothstep(0.85,1.0,pp),fly=sin(3.14159*pp);
      float tw=0.65+0.35*sin(uTime*(1.5+seed*3.0)+seed*60.0);
      float fl=pow(max(sin(uTime*(0.5+seed*0.9)+seed*90.0),0.0),60.0)*set;   // rare bright flash
      wave=exp(-pow((aT.x-wpos)*9.0,2.0))*set;
      if(lag>0.5){b=fly*0.7*(1.0-lag/3.5);sz=0.009*(1.0-lag/4.0);vRay=0.0;}   // ghost: glitter trail behind a flying star
      else{b=mix(0.3,1.0,e)*tw+fl*2.0+wave*1.3+fly*0.8;sz=0.013*(0.8+0.4*seed)*(1.0+fl*0.9+wave*0.5);vRay=0.3+fl*1.2+wave*0.6;}
      vCol=pal(seed+uTime*0.04+aT.x*0.6);
      vRot=seed*6.283+uTime*(seed-0.5)*0.6;
    }
    vB=b*uVis;
    vec3 dir=normalize(uC+p.x*uR+p.y*uU);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(dir*1500.0,1.0);
    gl_PointSize=vB<0.002?0.0:max(sz*projectionMatrix[1][1]*uViewH*0.5,1.5);
  }`,
  fragmentShader:`varying vec3 vCol;varying float vB,vRot,vRay;
  void main(){
    vec2 v=gl_PointCoord*2.0-1.0;float c=cos(vRot),s=sin(vRot);v=mat2(c,s,-s,c)*v;
    float r2=dot(v,v);if(r2>1.0)discard;
    float rays=exp(-abs(v.x)*20.0)*exp(-abs(v.y)*3.0)+exp(-abs(v.y)*20.0)*exp(-abs(v.x)*3.0);
    float a=(exp(-r2*40.0)*1.6+exp(-r2*7.0)*0.3+rays*vRay)*(1.0-r2);
    gl_FragColor=vec4(vCol*a*vB,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});
const pts=new THREE.Points(geo,mat);pts.frustumCulled=false;pts.renderOrder=901;   // right after the sky; no depth write: post.js treats it as sky
const vp=new THREE.Vector4();pts.onBeforeRender=r=>{r.getCurrentViewport(vp);U.uViewH.value=vp.w;};   // per eye in VR, follows adaptive resolution
scene.add(pts);

// ---------- set the greeting text (stone.js pop-up, save.js restore): rebuild targets, fly in again ----------
export function setGreeting(text){
  const t=(text||'').trim().slice(0,24);state.greet=t;
  if(t){buildGreeting(t);U.uForm.value=0;pendingClear=false;}
  else{pendingClear=true;if(U.uForm.value<=0){buildGreeting('');pendingClear=false;}}}

// ---------- per frame: assemble when night falls (only with a greeting), drift apart at dawn or on delete ----------
let up=false;
export function updateStarGreet(dt){
  const night=skyU.uStars.value;
  if(state.greet){if(night>.6)up=true;else if(night<.35)up=false;}else up=false;
  U.uForm.value=Math.min(1,Math.max(0,U.uForm.value+(up?dt/12:-dt/7)));
  if(pendingClear&&U.uForm.value<=0){buildGreeting('');pendingClear=false;}
  U.uVis.value=night*(1-skyU.uCloud.value*.6)*smooth(0,.3,night);
  pts.visible=U.uVis.value>.002&&nText>0;pts.position.copy(sky.position);}
export const STARGREET={U,get count(){return nText;}};
