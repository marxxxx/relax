// Per-frame lighting: sun and moon, sky colours, fog and colour grade, window glow and fire light.
import * as THREE from './three.js';
import {lerp,smooth} from './util.js';
import {renderer,scene,camera,fogX,BI} from './renderer.js';
import {canvasTex} from './textures.js';
import {FIRE} from './world.js';
import {WU} from './materials.js';
import {skyU,sky,skyAt,greyify} from './sky.js';
import {hemi,sun,LI} from './lights.js';
import {glowMat,winLight} from './cabin.js';
import {hearthLight,bounceLight,lanternLight,updateBeams} from './interior.js';
import {candleLight} from './upstairs.js';
import {fireLight} from './campfire.js';
import {target} from './controls.js';
import {PP} from './post.js';
import {state,cur} from './state.js';

const top=new THREE.Color(),hor=new THREE.Color(),sunCol=new THREE.Color(),tmp=new THREE.Color(),sT=new THREE.Color(),hT=new THREE.Color();
const sunDir=new THREE.Vector3();
const c=new THREE.Color(),c2=new THREE.Color(),P=new THREE.Vector3(),c2v=new THREE.Vector3(),fwd=new THREE.Vector3();
// values derived each frame that other modules' updates read
const env={top,hor,sunCol,sunDir};
// point-light shadow cubes cost 6 scene passes each: re-render them at a quarter of the frame rate, staggered (only animals and the door move in them)
fireLight.shadow.autoUpdate=hearthLight.shadow.autoUpdate=false;fireLight.shadow.needsUpdate=hearthLight.shadow.needsUpdate=true;
let shF=0;
// glow around sun/moon and the campfire: a stand-in for bloom on the built-in path (VR); depth-tested, so trees and hills cut it
const gTex=canvasTex(128,128,(g,w)=>{const gr=g.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.12,'rgba(255,255,255,.5)');
  gr.addColorStop(.4,'rgba(255,255,255,.12)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,w);});
const glowS=s=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map:gTex,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,transparent:true}));
  m.scale.setScalar(s);m.visible=false;m.frustumCulled=false;scene.add(m);return m;};
export const GLOW={sun:glowS(300),fire:glowS(4.5)};GLOW.fire.position.set(FIRE.x,.9,FIRE.z);

export function updateEnvironment(dt){
  // sun
  const th=(state.hour-6)/24*Math.PI*2;
  sunDir.set(Math.cos(th)*.85,Math.sin(th),-.45).normalize();
  const sy=sunDir.y;
  const day=smooth(-.1,.22,sy),night=1-smooth(-.16,.06,sy);
  skyAt(sy,top,hor);
  const cl=cur.cloud,dark=cur.storm*.5+cl*.15*day;
  greyify(top,cl*.8,dark);greyify(hor,cl*.7,dark*.7);
  if(cur.fog>.01){tmp.copy(hor).lerp(c2.setRGB(.62,.66,.7).multiplyScalar(.2+.8*smooth(-.2,.3,sy)),cur.fog*.6);hor.copy(tmp);}
  sunCol.setHex(0xff7a3a).lerp(c.setHex(0xfff0cc),smooth(0,.4,sy));
  // palette is authored in sRGB; the renderer works in linear space
  top.convertSRGBToLinear();hor.convertSRGBToLinear();sunCol.convertSRGBToLinear();


  skyU.uTop.value.copy(top);skyU.uHor.value.copy(hor);skyU.uSunCol.value.copy(sunCol);skyU.uSun.value.copy(sunDir);
  skyU.uStars.value=night;skyU.uCloud.value=cl;skyU.uFlash.value=state.flash*.6;
  state.auroraFade+=((state.aurora?1:0)-state.auroraFade)*Math.min(dt*3,1);skyU.uAurora.value=state.auroraFade;
  const golden=smooth(-.12,0,sy)*(1-smooth(.1,.38,sy));
  skyU.uCloudLit.value.setRGB(1,.97,.92).lerp(c.copy(sunCol).multiplyScalar(1.5),golden*.75).multiplyScalar((.12+.88*day)*(1-cur.storm*.55)).add(c.setRGB(.03,.04,.07).multiplyScalar(night));
  skyU.uCloudDark.value.copy(hor).lerp(top,.5).multiplyScalar(.62*(1-cur.storm*.5)).lerp(c.setRGB(.25,.12,.2),golden*.25);
  skyU.uWindOff.value+=dt*(.006+cur.wind*.03);
  WU.uSunDir.value.copy(sunDir);WU.uSunCol.value.copy(sunCol).multiplyScalar(day*(1-cl*.85)*(1-state.indoor*.5)*(.3+.7*golden));
  camera.getWorldPosition(sky.position);   // in VR the camera sits in the rig

  // lights
  const useSun=sy>-.04;
  const ld=useSun?sunDir:P.copy(sunDir).negate();
  sun.position.copy(target).addScaledVector(ld,140);sun.target.position.copy(target);
  if(useSun){sun.color.copy(sunCol);sun.intensity=day*(1.25+golden*.9)*(1-cl*.78)*LI;}
  else{sun.color.setHex(0x9fb2ff);sun.intensity=.45*smooth(-.04,-.3,sy)*(1-cl*.8)*LI;}
  hemi.color.copy(top).lerp(c.setRGB(1,1,1),.1*day).add(c.setRGB(.06,.07,.11));
  hemi.groundColor.setHex(0x3b3322).convertSRGBToLinear().multiplyScalar(.5+.9*day);
  hemi.intensity=((.34+day*.36)*(1-cur.storm*.25)+state.flash*2.5)*LI;

  // fog and colour grade: the post pass or the same values in the built-in path's shader chunks (VR; renderer.js)
  const fogDens=(.0026+cur.fog*.032+cur.rain*.006+cur.snow*.009)*(1-state.indoor*.85);
  const expo=1.0+night*.25*(1-state.indoor)+state.indoor*.3*day;
  const fStart=lerp(40,3,Math.max(cur.fog,cur.snow*.6,cur.rain*.4))*(1-state.indoor*.7),fFall=lerp(.026,.015,cur.fog),fHaze=.0006*(1-state.indoor*.9)+cur.fog*.004;
  const fSun=c2.copy(hor).lerp(sunCol,.55*(1-cl*.7)*smooth(-.1,.05,sy));
  // colour grade: two-tone palettes per time of day
  sT.setRGB(.55,.72,.85).lerp(c.setRGB(.62,.45,.85),golden).lerp(c.setRGB(.38,.5,.92),night*.85).lerp(c.setRGB(.62,.46,.4),state.indoor*.7);
  hT.setRGB(1,.93,.78).lerp(c.setRGB(1,.68,.42),golden).lerp(c.setRGB(.7,.85,1),night*.7).lerp(c.setRGB(1,.74,.48),state.indoor*.6);
  const sat=1.1-cur.storm*.15-cur.fog*.08;
  if(state.xr){fogX.color.copy(hor);fogX.density=fogDens*.55;renderer.toneMappingExposure=expo;
    Object.assign(BI.fogH,{x:fStart,y:fFall,z:fHaze});Object.assign(BI.fogSun,{x:fSun.r,y:fSun.g,z:fSun.b});Object.assign(BI.fogDir,{x:sunDir.x,y:sunDir.y,z:sunDir.z});
    Object.assign(BI.gradeA,{x:sT.r,y:sT.g,z:sT.b,w:sat});Object.assign(BI.gradeB,{x:hT.r,y:hT.g,z:hT.b,w:1});}
  else{const C=PP.comp.uniforms;
    C.uFogCol.value.copy(hor);C.uFogSun.value.copy(fSun);C.uSunDir.value.copy(sunDir);
    C.uFogDens.value=fogDens*.55;C.uFogStart.value=fStart;C.uFogFall.value=fFall;C.uHaze.value=fHaze;
    C.uExposure.value=expo;C.uTime.value=state.T;
    // shafts: from the sun by day, faintly from the moon at night
    const lightDir=sy>-.04?sunDir:P.copy(sunDir).negate();
    const sp3=c2v.copy(lightDir).multiplyScalar(1000).add(camera.position).project(camera);
    camera.getWorldDirection(fwd);
    const facing=smooth(.0,.35,fwd.dot(lightDir));
    PP.occ.uniforms.uSunUV.value.set(sp3.x*.5+.5,sp3.y*.5+.5);PP.radial.uniforms.uSunUV.value.copy(PP.occ.uniforms.uSunUV.value);
    C.uRayCol.value.copy(sy>-.04?sunCol:c.setRGB(.5,.6,.9));
    C.uRayInt.value=facing*(sy>-.04?smooth(-.04,.06,sy):.25*smooth(-.04,-.25,sy))*(1-cl*.8)*(.45+cur.fog*.7+state.wet*.3)*.55;
    C.uShadowTint.value.copy(sT);C.uHighTint.value.copy(hT);C.uSat.value=sat;}

  // windows & fire
  const glow=Math.max(night,cl*.35,(1-day)*.6);
  glowMat.opacity=glow*.55;winLight.intensity=glow*1.4*LI;
  const fireScale=1-cur.rain*.55;
  const bi=state.xr;GLOW.sun.visible=GLOW.fire.visible=bi;
  if(bi){camera.getWorldPosition(c2v);GLOW.sun.position.copy(c2v).addScaledVector(ld,1200);
    GLOW.sun.material.color.copy(useSun?sunCol:c.setRGB(.62,.7,1)).multiplyScalar(useSun?.55*day*(1-cl*.85):.18*night*(1-cl*.9));
    GLOW.fire.material.color.setRGB(1,.45,.15).multiplyScalar(fireScale*(.25+night*.45)*(1-state.indoor*.6));}
  fireLight.intensity=(1.3+night*1.6)*fireScale*(.82+.18*Math.sin(state.T*13)*Math.sin(state.T*7.3+1)+.06*Math.random())*LI;

  shF=(shF+1)&3;if(shF===0)fireLight.shadow.needsUpdate=true;else if(shF===2)hearthLight.shadow.needsUpdate=true;
  hearthLight.intensity=(.9+night*.4)*(.8+.2*Math.sin(state.T*11+2)*Math.sin(state.T*6.1)+.06*Math.random())*LI;
  lanternLight.intensity=(.25+glow*.6)*LI;
  candleLight.intensity=(.35+glow*.5)*(.85+.15*Math.sin(state.T*13)*Math.sin(state.T*7.3))*LI;
  const sunIn=day*(1-cl*.9);
  bounceLight.intensity=hearthLight.intensity*.22+sunIn*.45*LI;   // hearthLight already carries LI
  updateBeams(sunDir,.32*sunIn*(1+cur.fog*.5),c.copy(sunCol));
  return Object.assign(env,{sy,day,night,golden,cl,glow,fireScale,sunIn});
}
