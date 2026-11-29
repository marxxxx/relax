import * as THREE from './three.js';
import {$,isMobile} from './util.js';

// ---------- renderer / scene ----------
export const canvas=$('scene');
export let renderer;
// the canvas renders through the post pass (FXAA), so its MSAA would only cost bandwidth: a WebGL2 context without it
// (same attributes three would request). three ≥r163 needs WebGL2.
const gl2=canvas.getContext('webgl2',{alpha:false,depth:true,stencil:false,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance',xrCompatible:true});
const noGL=()=>{$('loader').innerHTML='<p>Dein Browser kann hier kein WebGL starten. Versuche Chrome, Safari oder Firefox in aktueller Version.</p>';};
if(!gl2){noGL();throw new Error('WebGL2 missing');}
// three's XR manager reads the context attributes once, here at creation, and asks the XR layer for MSAA (samples 4) if they say
// antialias: the canvas has none (FXAA in the post pass), but three copies the frame into the XR layer, which should have it
const ga=gl2.getContextAttributes;gl2.getContextAttributes=()=>Object.assign(ga.call(gl2),{antialias:true});
try{renderer=new THREE.WebGLRenderer({canvas,context:gl2});}
catch(e){ noGL(); throw e; }
finally{ delete gl2.getContextAttributes; }
renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.5:2));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.NoToneMapping;   // post pass tone-maps; VR (built-in path): CustomToneMapping = ACES + grade (below)
renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;   // soft edges via each light's shadow.radius (PCFSoftShadowMap is gone)

export const scene=new THREE.Scene();
export const fogX=new THREE.FogExp2(0xaabbcc,.003);   // built-in fog: VR (no post pass there)
scene.fog=null;
// ---------- built-in look (VR): height fog + colour grade, patched into three's shader chunks before any material compiles ----------
// The post pass (post.js) does both outside VR; without it (scene.fog=fogX) the FogExp2 path becomes the same analytic height fog and
// CustomToneMapping becomes ACES + the post pass's grade. Extra uniforms are shared by reference: plain {x,y,z(,w)} objects survive
// three's cloneUniforms (only Vector/Color/… get cloned) and upload like vectors. environment.js writes them.
// BI.fogH: start distance, height falloff, haze · fogSun/fogDir: sun-side fog tint · gradeA: shadow tint + saturation · gradeB: highlight tint + strength
// camRot/camPos: the rendering camera's world rotation and position, set per render in scene.onBeforeRender (after the XR camera update) —
// three's own viewMatrix/cameraPosition uploads skip points, lines, basic and lambert materials
export const BI={fogH:{x:30,y:.026,z:.0006},fogSun:{x:0,y:0,z:0},fogDir:{x:0,y:1,z:0},gradeA:{x:1,y:1,z:1,w:1},gradeB:{x:1,y:1,z:1,w:0},camRot:new Float32Array([1,0,0,0,1,0,0,0,1]),camPos:{x:0,y:0,z:0}};
export const BIU={bFogH:{value:BI.fogH},bFogSun:{value:BI.fogSun},bFogDir:{value:BI.fogDir},bCamRot:{value:BI.camRot},bCamPos:{value:BI.camPos},bGradeA:{value:BI.gradeA},bGradeB:{value:BI.gradeB}};
const m3=new THREE.Matrix3(),v3=new THREE.Vector3();
scene.onBeforeRender=(r,s,cam)=>{if(!s.fog)return;BI.camRot.set(m3.setFromMatrix4(cam.matrixWorld).elements);v3.setFromMatrixPosition(cam.matrixWorld);BI.camPos.x=v3.x;BI.camPos.y=v3.y;BI.camPos.z=v3.z;};
{const SC=THREE.ShaderChunk;
  SC.fog_pars_vertex='#ifdef USE_FOG\n varying float vFogDepth;\n #ifdef FOG_EXP2\n  uniform mat3 bCamRot;varying vec3 vFogRay;\n #endif\n#endif';
  // ray from the camera in world space (both eyes share the head's rotation; their few cm offset doesn't matter for fog)
  SC.fog_vertex='#ifdef USE_FOG\n vFogDepth=-mvPosition.z;\n #ifdef FOG_EXP2\n  vFogRay=bCamRot*mvPosition.xyz;\n #endif\n#endif';
  SC.fog_pars_fragment=`#ifdef USE_FOG
 uniform vec3 fogColor;varying float vFogDepth;
 #ifdef FOG_EXP2
  uniform float fogDensity;uniform vec3 bFogH,bFogSun,bFogDir,bCamPos;varying vec3 vFogRay;
  float hFog(out vec3 fc){   // as post.js: density thinning with height, from a start distance, plus a little haze
    float d=length(vFogRay);vec3 rd=vFogRay/max(d,1e-4);d=max(d-bFogH.x,0.0);
    float ry=abs(rd.y)<1e-3?1e-3:rd.y,b=max(bFogH.y,1e-4);   // b>0: a material missing these uniforms must not get 0/0
    float f=1.0-exp(-fogDensity*exp(-max(bCamPos.y,-5.0)*b)*(1.0-exp(-d*ry*b))/(ry*b));
    #ifdef FOG_SKY
     f*=0.92;
    #else
     f=1.0-(1.0-f)*exp(-d*bFogH.z);
    #endif
    fc=mix(fogColor,bFogSun,pow(max(dot(rd,bFogDir),0.0),6.0));return clamp(f,0.0,1.0);}
 #else
  uniform float fogNear;uniform float fogFar;
 #endif
#endif`;
  SC.fog_fragment=`#ifdef USE_FOG
 #ifdef FOG_EXP2
  vec3 fogC;float fogFactor=hFog(fogC);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,fogFactor);
 #else
  float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
 #endif
#endif`;
  // r128 non-physical point-light falloff (three ≥r155 only has the physical inverse-square one); with LI (lights.js) the levels match r128
  SC.lights_pars_begin=SC.lights_pars_begin.replace(/float getDistanceAttenuation\([\s\S]*?\n\}/,`float getDistanceAttenuation(const in float lightDistance,const in float cutoffDistance,const in float decayExponent){   // r128 non-physical falloff
  if(cutoffDistance>0.0&&decayExponent>0.0)return pow(saturate(-lightDistance/cutoffDistance+1.0),decayExponent);
  return 1.0;}`);
  if(!SC.lights_pars_begin.includes('r128 non-physical falloff'))console.error('lights_pars_begin patch failed');
  // r128 diffuse: three ≥r15x takes the Fresnel/multi-scattering share off the diffuse term (≈1–4 % darker on these rough dielectrics)
  {const D=[[' * diffuseBRDF * ( 1.0 - F );',' * diffuseBRDF;'],[' * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );',' * BRDF_Lambert( material.diffuseContribution );']];
    if(!D.every(([a])=>SC.lights_physical_pars_fragment.includes(a)))console.error('lights_physical_pars_fragment patch failed');
    for(const [a,b] of D)SC.lights_physical_pars_fragment=SC.lights_physical_pars_fragment.replace(a,b);}
  // grade as post.js (applied there in sRGB, here on an approximate sRGB of the ACES result); strength 0 = plain ACES, which is also what
  // a material without these uniforms gets (unset uniforms read 0)
  SC.tonemapping_pars_fragment=SC.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`uniform vec4 bGradeA,bGradeB;
vec3 CustomToneMapping(vec3 color){vec3 c=ACESFilmicToneMapping(color);if(bGradeB.w<=0.0)return c;
  vec3 s=pow(c,vec3(1.0/2.2));float l=dot(s,vec3(.299,.587,.114));vec3 g=mix(vec3(l),s,bGradeA.w);
  g=mix(g,g*bGradeA.rgb*1.3,(1.0-smoothstep(0.0,0.55,l))*0.5);
  g=mix(g,1.0-(1.0-g)*(1.0-bGradeB.rgb*0.35),smoothstep(0.5,1.0,l)*0.35);
  g=mix(g,g*g*(3.0-2.0*g),0.35);
  return pow(mix(s,clamp(g,0.0,1.0),bGradeB.w),vec3(2.2));}`);
  // every material carrying fog uniforms also gets the grade ones (custom ShaderMaterials with fog clone UniformsLib.fog)
  for(const U of [THREE.UniformsLib.fog,...Object.values(THREE.ShaderLib).map(l=>l.uniforms)])
    for(const k in BIU)if(U.fogDensity||k.startsWith('bGrade'))U[k]={value:BIU[k].value};}
export const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,2500);
export const rig=new THREE.Group();scene.add(rig);   // VR: carries the camera to the player's spot, the headset turns it inside
