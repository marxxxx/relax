import {$,isMobile} from './util.js';

// ---------- renderer / scene ----------
export const canvas=$('scene');
export let renderer;
// WebGL2 renders through the post pass (FXAA) into the canvas, so its MSAA would only cost bandwidth: ask for a WebGL2 context without it
// (same attributes three would request); WebGL1 falls back to three's own context with MSAA
const gl2=canvas.getContext('webgl2',{alpha:false,depth:true,stencil:false,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance',xrCompatible:true});
try{renderer=new THREE.WebGLRenderer(gl2?{canvas,context:gl2}:{canvas,antialias:!isMobile||devicePixelRatio<2,powerPreference:'high-performance'});}
catch(e){ $('loader').innerHTML='<p>Dein Browser kann hier kein WebGL starten. Versuche Chrome, Safari oder Firefox in aktueller Version.</p>'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.5:2));
renderer.setSize(innerWidth,innerHeight);
renderer.outputEncoding=THREE.sRGBEncoding;
export const POST=renderer.capabilities.isWebGL2;
renderer.toneMapping=POST?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;

export const scene=new THREE.Scene();
export const fogX=new THREE.FogExp2(0xaabbcc,.003);   // built-in fog: WebGL1, and in VR (no post pass there)
scene.fog=POST?null:fogX;
export const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,2500);
export const rig=new THREE.Group();scene.add(rig);   // VR: carries the camera to the player's spot, the headset turns it inside
