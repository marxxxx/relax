// Walk floor vs the rendered terrain: the terrain mesh (terrain.js) is a grid of linear triangles over heightAt, so at the foot of
// the cliff it spans from the beach to the cliff top and lies far above heightAt. Walking on heightAt there puts the eye inside the
// slope (you see the plateau and its trees from below). Check: floorAt never lies below the rendered mesh where you can stand.
// Usage: node tools/floor-check.mjs [--mobile]   (--mobile: the coarse phone grid)
import path from 'node:path';
import url from 'node:url';
import {registerHooks} from 'node:module';

const mobile=process.argv.includes('--mobile');
globalThis.matchMedia=()=>({matches:mobile});
globalThis.innerWidth=1200;globalThis.innerHeight=800;
const STUB='export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}\nexport const ColorManagement={enabled:true};';
registerHooks({resolve:(s,c,next)=>s==='three'?{url:'data:text/javascript,'+encodeURIComponent(STUB),shortCircuit:true}:next(s,c)});
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const imp=f=>import(url.pathToFileURL(path.join(root,f)).href);
const W=await imp('web/js/world.js'),C=await imp('web/js/collision.js');

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
// reference model of the rendered mesh: PlaneGeometry(1600,1600,N,N) rotated flat, vertex (i,j) at (i*s-800, j*s-800),
// cells split along the (i,j+1)-(i+1,j) diagonal (three's PlaneGeometry index order)
const TS=1600,N=mobile?240:580,s=TS/N;
ok(W.TSEG===N&&W.TS===TS,`world.js exports the terrain grid TS=${W.TS} TSEG=${W.TSEG} (expected ${TS}/${N}, ${mobile?'mobile':'desktop'})`);
const H=(i,j)=>W.heightAt(i*s-TS/2,j*s-TS/2);
const mesh=(x,z)=>{const gx=(x+TS/2)/s,gz=(z+TS/2)/s,i=Math.floor(gx),j=Math.floor(gz),fx=gx-i,fz=gz-j;
  const ha=H(i,j),hb=H(i,j+1),hc=H(i+1,j+1),hd=H(i+1,j);
  return fx+fz<=1?ha+(hd-ha)*fx+(hb-ha)*fz:hc+(hb-hc)*(1-fx)+(hd-hc)*(1-fz);};

// the coast from the beach up to the house, .5 m steps: every standable spot
let worst=[0,"-","-"],n=0;
for(let x=-130;x<=20;x+=.5)for(let z=-120;z<=120;z+=.5){const h=W.heightAt(x,z);if(h<W.SEA+.25||C.blocked(x,z,h))continue;n++;
  const d=mesh(x,z)-C.floorAt(x,z,0);if(d>worst[0])worst=[d,x,z];}
ok(worst[0]<.02,`floorAt is on or above the rendered mesh at ${n} spots (worst ${worst[0].toFixed(2)} m below at (${worst[1]},${worst[2]}))`);
// the known spot at the foot of the cliff (desktop: eye 1.62 m was .1 m under the surface)
{const x=-62,z=59;ok(C.floorAt(x,z,0)+1.62>mesh(x,z)+1,`cliff foot (-62,59): eye ${(C.floorAt(x,z,0)+1.62).toFixed(2)} well above the mesh ${mesh(x,z).toFixed(2)}`);}
// the beach→house path stays walkable: no step along the trail + gully is too steep
{const P=[[-4.6,4.5],[-14,7.5],[-25,6.5],...W.GULLY.map(p=>[p[0],p[1]])];let bad=null;
  for(let k=0;k<P.length-1&&!bad;k++){const a=P[k],b=P[k+1],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let t=0;t+.1<=L;t+=.1){const x0=a[0]+(b[0]-a[0])*t/L,z0=a[1]+(b[1]-a[1])*t/L,x1=a[0]+(b[0]-a[0])*(t+.1)/L,z1=a[1]+(b[1]-a[1])*(t+.1)/L;
      if(C.tooSteep(x1,z1,x0,z0,0)){bad=[x0,z0];break;}}}   // walking up: from the beach end towards the clearing
  ok(!bad,`trail + gully walkable uphill${bad?` — blocked at (${bad[0].toFixed(1)},${bad[1].toFixed(1)})`:''}`);}
// the cliff face itself stays blocked
{const open=[];for(let z=-60;z<=60;z+=10){if(Math.abs(z-20)<25)continue;   // skip where the gully cuts through
    const e=W.coastEdge(z);let blk=false;for(let x=e-10;x<e+10&&!blk;x+=.1)blk=C.tooSteep(x,z,x+.1,z,0);if(!blk)open.push(z);}
  ok(!open.length,`the cliff face stays too steep to climb straight up${open.length?` — open at z=${open}`:''}`);}

console.log(fails?`${fails} FAILURES`:'ALL OK');
process.exit(fails?1:0);
