// Star greeting: at night stars fly in from across the sky and spell "Frohe Weihnachten" / "Elias" (the dot on the i is a big star);
// they twinkle, flash, breathe, a glitter wave sweeps through, shooting stars cross; at dawn they drift back out. Uses no rnd().
import * as THREE from './three.js';
import {scene} from './renderer.js';
import {WU} from './materials.js';
import {skyU,sky} from './sky.js';
import {hash,isMobile,smooth} from './util.js';

// ---------- layout: text sampled from a canvas into tangent-plane coords around the centre direction C ----------
const AZ=.95,EL=.2;   // centre direction: where the start view looks (controls.js az), ~11° up: the block spans ~4..19°
const C=new THREE.Vector3(-Math.sin(AZ)*Math.cos(EL),Math.sin(EL),-Math.cos(AZ)*Math.cos(EL)).normalize();
const RV=new THREE.Vector3().crossVectors(C,new THREE.Vector3(0,1,0)).normalize(),UV=new THREE.Vector3().crossVectors(RV,C);
const L1='Frohe Weihnachten',L2='El\u0131as',F1=150,F2=240,FONT=f=>`bold ${f}px 'Trebuchet MS', Verdana, 'DejaVu Sans', sans-serif`;   // \u0131: dotless i, its dot is the big star
const cv=document.createElement('canvas');cv.width=2048;cv.height=640;
const g=cv.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.textBaseline='alphabetic';
g.font=FONT(F1);const w1=g.measureText(L1).width;
g.font=FONT(F2);const w2=g.measureText(L2).width,wEl=g.measureText('El').width,wI=g.measureText('\u0131').width,xh=g.measureText('x').actualBoundingBoxAscent||F2*.48;
const B1=170,B2=420,x1=(cv.width-w1)/2,x2=(cv.width-w2)/2;
g.font=FONT(F1);g.fillText(L1,x1,B1);g.font=FONT(F2);g.fillText(L2,x2,B2);
const px=g.getImageData(0,0,cv.width,cv.height).data;
const TOP=B1-F1*.75,BOT=B2+F2*.22,K=.26/(BOT-TOP),CX=cv.width/2,CY=(TOP+BOT)/2;   // whole block .26 tangent units (~15°) tall
const toT=(x,y)=>[(x-CX)*K,-(y-CY)*K];

const T=[],S=[],P=[];   // target xy, start xy, (seed, kind, lag, u)
const GH=2;   // ghost copies per star: glitter trail while flying
function star(tx,ty,kind,i){const s=hash(i*.731,kind*13.1+.5);
  const a=hash(i*1.37,7.7)*6.283,r=.5+hash(i*2.11,3.3)*1.1,sx=Math.cos(a)*r*1.3,sy=.15+Math.abs(Math.sin(a))*r*.55;   // start: scattered over the sky, above the horizon
  const u=kind===1?.72+(tx+.2)*.5:kind===2?1:(tx/.9+.5)*.7;   // assembly order: line 1 left to right, then Elias, the big star last
  for(let l=0;l<=(kind===2?0:GH);l++){T.push(tx,ty);S.push(sx,sy);P.push(s,kind,l,u);}}
let n=0;
function sample(y0,y1,step,kind){
  for(let y=y0;y<y1;y+=step)for(let x=0;x<cv.width;x+=step){
    const jx=x+(hash(x*.13,y*.71)-.5)*step*.7,jy=y+(hash(x*.57,y*.29)-.5)*step*.7,X=Math.round(jx),Y=Math.round(jy);
    if(X<0||Y<0||X>=cv.width||Y>=cv.height||px[(Y*cv.width+X)*4+3]<128)continue;
    const [tx,ty]=toT(jx,jy);star(tx,ty,kind,n++);}}
const ST=(isMobile?1.35:1)*.006/K;   // sample step in canvas px
sample(0,B1+F1*.3,ST,0);sample(B1+F1*.3,cv.height,ST*1.15,1);
const [bx,by]=toT(x2+wEl+wI*.5+F2*.04,B2-xh-F2*.2);star(bx,by,2,n++);   // big star: the dot of the i
const MET=isMobile?2:3,MK=16;   // shooting stars x trail points
for(let m=0;m<MET;m++)for(let k=0;k<MK;k++){T.push(0,0);S.push(0,0);P.push(m/MET+.13,3,k/MK,0);}

const geo=new THREE.BufferGeometry();
geo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(T.length/2*3),3));   // unused: the shader places every point
geo.setAttribute('aT',new THREE.Float32BufferAttribute(T,2));geo.setAttribute('aS',new THREE.Float32BufferAttribute(S,2));geo.setAttribute('aP',new THREE.Float32BufferAttribute(P,4));

// ---------- shader ----------
const U={uTime:WU.uTime,uForm:{value:0},uVis:{value:0},uViewH:{value:1000},uC:{value:C},uR:{value:RV},uU:{value:UV}};
const mat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec2 aT,aS;attribute vec4 aP;
  uniform float uTime,uForm,uVis,uViewH;uniform vec3 uC,uR,uU;
  varying vec3 vCol;varying float vB,vRot,vRay,vKind;
  vec3 pal(float h){h=fract(h)*4.0;vec3 a=vec3(1.0,0.96,0.88),b=vec3(1.0,0.75,0.3),c=vec3(0.55,0.78,1.0),d=vec3(1.0,0.55,0.85);
    return h<1.0?mix(a,b,h):h<2.0?mix(b,c,h-1.0):h<3.0?mix(c,d,h-2.0):mix(d,a,h-3.0);}
  void main(){
    float seed=aP.x,kind=aP.y,lag=aP.z,u=aP.w,sz,b;vec2 p;vRot=0.0;vRay=0.35;vKind=kind;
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
      else{b=mix(0.3,1.0,e)*tw+fl*2.0+wave*1.3+fly*0.8;sz=(kind>0.5?0.017:0.013)*(0.8+0.4*seed)*(1.0+fl*0.9+wave*0.5);vRay=0.3+fl*1.2+wave*0.6;}
      vCol=pal(seed+uTime*0.04+aT.x*0.6);
      if(kind>0.5){vCol=mix(vCol,vec3(1.0,0.72,0.28),0.75);b*=1.25;}   // Elias: golden, brighter
      vRot=seed*6.283+uTime*(seed-0.5)*0.6;
      if(kind>1.5){b=(1.8+0.5*sin(uTime*2.0))*mix(0.3,1.0,e)+wave;sz=0.08*(1.0+0.1*sin(uTime*1.7))*mix(0.4,1.0,e);vRot=uTime*0.35;vRay=1.0;vCol=vec3(1.0,0.9,0.6);}
    }
    vB=b*uVis;
    vec3 dir=normalize(uC+p.x*uR+p.y*uU);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(dir*1500.0,1.0);
    gl_PointSize=vB<0.002?0.0:max(sz*projectionMatrix[1][1]*uViewH*0.5,1.5);
  }`,
  fragmentShader:`varying vec3 vCol;varying float vB,vRot,vRay,vKind;
  void main(){
    vec2 v=gl_PointCoord*2.0-1.0;float c=cos(vRot),s=sin(vRot);v=mat2(c,s,-s,c)*v;
    float r2=dot(v,v);if(r2>1.0)discard;
    float rays=exp(-abs(v.x)*20.0)*exp(-abs(v.y)*3.0)+exp(-abs(v.y)*20.0)*exp(-abs(v.x)*3.0);
    if(vKind>1.5&&vKind<2.5){vec2 w=mat2(0.7071,0.7071,-0.7071,0.7071)*v;rays+=0.55*(exp(-abs(w.x)*26.0)*exp(-abs(w.y)*5.0)+exp(-abs(w.y)*26.0)*exp(-abs(w.x)*5.0));}
    float a=(exp(-r2*40.0)*1.6+exp(-r2*7.0)*0.3+rays*vRay)*(1.0-r2);
    gl_FragColor=vec4(vCol*a*vB,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});
const pts=new THREE.Points(geo,mat);pts.frustumCulled=false;pts.renderOrder=901;   // right after the sky; no depth write: post.js treats it as sky
const vp=new THREE.Vector4();pts.onBeforeRender=r=>{r.getCurrentViewport(vp);U.uViewH.value=vp.w;};   // per eye in VR, follows adaptive resolution
scene.add(pts);

// ---------- per frame: assemble when night falls, drift apart at dawn ----------
let up=false;
export function updateStarGreet(dt){
  const night=skyU.uStars.value;if(night>.6)up=true;else if(night<.35)up=false;
  U.uForm.value=Math.min(1,Math.max(0,U.uForm.value+(up?dt/12:-dt/7)));
  U.uVis.value=night*(1-skyU.uCloud.value*.6)*smooth(0,.3,night);
  pts.visible=U.uVis.value>.002;pts.position.copy(sky.position);
}
export const STARGREET={U,count:n};
