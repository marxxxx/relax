import * as THREE from './three.js';
export const $ = id => document.getElementById(id);
export const isMobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;

// ---------- helpers ----------
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);};
export function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
export function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=hash(xi,yi),b=hash(xi+1,yi),c=hash(xi,yi+1),d=hash(xi+1,yi+1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
export function fbm(x,y){let f=0,a=.5,fr=1;for(let i=0;i<5;i++){f+=a*vnoise(x*fr,y*fr);fr*=2.03;a*=.5;}return f;}
// seeded so the world (trees, rocks, grass …) is laid out identically on every load
let seed=7;export const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
export function distSeg(px,pz,ax,az,bx,bz){const vx=bx-ax,vz=bz-az,t=clamp(((px-ax)*vx+(pz-az)*vz)/(vx*vx+vz*vz),0,1);return Math.hypot(px-ax-vx*t,pz-az-vz*t);}
// ---------- instanced meshes: split into grid cells with their own bounds ----------
// one InstancedMesh spread over the map is never frustum-culled (three r128 culls it by the geometry's sphere at the origin), so it
// is drawn whole into the camera and every shadow pass. Per-cell meshes (sharing the vertex buffers) let three skip the cells out of view.
export function chunkInstances(src,cell,pad=1){
  const g=src.geometry,M=new THREE.Matrix4(),P=new THREE.Vector3(),C=new THREE.Color(),cells=new Map();
  if(!g.boundingSphere)g.computeBoundingSphere();const gr=g.boundingSphere.center.length()+g.boundingSphere.radius;
  for(let i=0;i<src.count;i++){src.getMatrixAt(i,M);P.setFromMatrixPosition(M);const k=Math.floor(P.x/cell)+','+Math.floor(P.z/cell);
    let a=cells.get(k);if(!a)cells.set(k,a=[]);a.push(i);}
  const out=[];
  for(const ids of cells.values()){
    const geo=new THREE.BufferGeometry();geo.index=g.index;for(const a in g.attributes)geo.setAttribute(a,g.attributes[a]);
    const m=new THREE.InstancedMesh(geo,src.material,ids.length),box=new THREE.Box3();let s=0;
    ids.forEach((id,j)=>{src.getMatrixAt(id,M);m.setMatrixAt(j,M);box.expandByPoint(P.setFromMatrixPosition(M));s=Math.max(s,M.getMaxScaleOnAxis());
      if(src.instanceColor){src.getColorAt(id,C);m.setColorAt(j,C);}});
    geo.boundingSphere=box.getBoundingSphere(new THREE.Sphere());geo.boundingSphere.radius+=gr*s+pad;   // pad: wind sway
    for(const k of ['castShadow','receiveShadow','customDepthMaterial','customDistanceMaterial','renderOrder'])m[k]=src[k];
    m.frustumCulled=true;   // InstancedMesh switches it off in its constructor
    out.push(m);}
  return out;}
