// Checks for web/js/snowpack.js (snow cover + lake ice: build-up while snowing, thaw in game time) and the walkable ice in collision.js.
// Usage: node tools/snow-check.mjs
import path from 'node:path';
import url from 'node:url';
import {registerHooks} from 'node:module';

globalThis.matchMedia=()=>({matches:false});
globalThis.innerWidth=1200;globalThis.innerHeight=800;
const STUB='export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}\nexport const ColorManagement={enabled:true};';
registerHooks({resolve:(s,c,next)=>s==='three'?{url:'data:text/javascript,'+encodeURIComponent(STUB),shortCircuit:true}:next(s,c)});
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const imp=f=>import(url.pathToFileURL(path.join(root,f)).href);
const {ICE_WALK,stepSnow,thawAway}=await imp('web/js/snowpack.js');
const W=await imp('web/js/world.js'),C=await imp('web/js/collision.js'),{state}=await imp('web/js/state.js');

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
const DT=.05;
let inRange=true;
const step=(s,dt,gh,w)=>{stepSnow(s,dt,gh,w);if(!(s.snowCover>=0&&s.snowCover<=1&&s.ice>=0&&s.ice<=1))inRange=false;};
const SNOW={snow:1,rain:0,sun:0},NIGHT={snow:0,rain:0,sun:0},RAIN={snow:0,rain:1,sun:0};
// real seconds until cond (snowing), max 600 s
const until=(s,w,cond)=>{let t=0;while(!cond(s)&&t<600){step(s,DT,DT/20,w);t+=DT;}return t;};

// ---------- build-up while snowing ----------
{const s={snowCover:0,ice:0};const t=until(s,SNOW,s=>s.snowCover>=.99);ok(t<=35,`snowfall: full cover after ${t.toFixed(1)} s (≤ 35)`);}
{const s={snowCover:0,ice:0};const t=until(s,SNOW,s=>s.ice>=ICE_WALK);ok(t<=70&&t>30,`snowfall: lake walkable after ${t.toFixed(1)} s (30 < t ≤ 70)`);}
// ---------- thaw in game time ----------
const full=()=>({snowCover:1,ice:1});
{const s=full();for(let h=0;h<12;h+=DT/20)step(s,DT,DT/20,NIGHT);
  ok(s.snowCover>=.7&&s.ice>=ICE_WALK,`clear night, 12 game h: snow stays (${s.snowCover.toFixed(2)}), ice still walkable (${s.ice.toFixed(2)})`);}
{const s=full();let h=6,t=0,iceAt=null;   // clear weather from 6:00, sun from 7 to 19
  while(s.snowCover>0&&t<96){const g=.01;step(s,g*20,g,{snow:0,rain:0,sun:h%24>=7&&h%24<19?1:0});h+=g;t+=g;}
  iceAt=s.ice;ok(t>=3&&t<=6,`clear day: snow gone after ${t.toFixed(1)} game h (3–6)`);
  ok(iceAt>0,`ice outlasts the snow (${iceAt.toFixed(2)} left when the snow is gone)`);
  let t2=0;while(s.ice>0&&t2<200){step(s,.2,.01,{snow:0,rain:0,sun:h%24>=7&&h%24<19?1:0});h+=.01;t2+=.01;}
  ok(s.ice===0&&t2<=10,`…and thaws within 10 more game h (${t2.toFixed(1)} h)`);}
{const s=full();let t=0;while(s.snowCover>0&&t<48){step(s,.2,.01,RAIN);t+=.01;}ok(t<=4,`rain: snow gone after ${t.toFixed(1)} game h (≤ 4)`);}
{const s={snowCover:.6,ice:.95};for(let i=0;i<12000;i++)step(s,DT,0,{snow:0,rain:1,sun:1});
  ok(s.snowCover===.6&&s.ice===.95,'paused time (gh = 0): nothing thaws in 600 s');}
{const s={snowCover:.2,ice:.5};const t=until(s,SNOW,s=>s.snowCover>=.99&&s.ice>=ICE_WALK);ok(t<=40,`snow again after a partial thaw: built up again in ${t.toFixed(1)} s`);}
// ---------- time away (save.js: replayed on resume) ----------
const CLEAR={snow:0,rain:0,cloud:.12};
{const s=full();thawAway(s,7200,{snow:1,rain:0,cloud:.82});ok(s.snowCover===1&&s.ice===1,'away while snowing: nothing thaws');}
{const s=full();thawAway(s,7200,CLEAR);ok(s.snowCover===0&&s.ice===0,`2 h away, clear: snow and ice gone (${s.snowCover.toFixed(2)}, ${s.ice.toFixed(2)})`);}
{const s=full();thawAway(s,60,CLEAR);ok(s.snowCover>0&&s.snowCover<1&&s.ice===1,`1 min away, clear: snow partly gone (${s.snowCover.toFixed(2)}), ice still there`);}
{const s=full(),s2=full();thawAway(s,NaN,CLEAR);thawAway(s2,-100,CLEAR);ok(s.snowCover===1&&s.ice===1&&s2.snowCover===1&&s2.ice===1,'away: missing or negative time changes nothing');}
{const s=full(),t0=performance.now();thawAway(s,1e9,CLEAR);const ms=performance.now()-t0;ok(ms<50&&s.snowCover===0&&s.ice===0,`long absence: capped, ${ms.toFixed(1)} ms`);}
ok(inRange,'snowCover and ice stay in [0,1]');

// ---------- walkable ice ----------
const cx=W.LAKE.x,cz=W.LAKE.z;
state.ice=0;ok(C.blocked(cx,cz,0)&&C.openLake(cx,cz),'open lake: the lake blocks walking');
state.ice=1;ok(!C.blocked(cx,cz,0)&&!C.openLake(cx,cz),'frozen lake: walkable');
ok(Math.abs(C.floorAt(cx,cz,0)-W.LAKE.y)<1e-6,`frozen lake: the floor is the ice at ${W.LAKE.y} (${C.floorAt(cx,cz,0).toFixed(2)})`);
{let worst=0,steep=null;
  for(let k=0;k<16;k++){const a=k/16*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);let prev=C.floorAt(cx,cz,0);
    for(let r=.1;r<=W.LAKE.r*1.6;r+=.1){const x=cx+dx*r,z=cz+dz*r,f=C.floorAt(x,z,0);worst=Math.max(worst,Math.abs(f-prev));prev=f;
      if(!steep&&!C.blocked(x,z,f)&&C.tooSteep(cx+dx*(r-.1),cz+dz*(r-.1),x,z,0))steep=[x,z];}}
  ok(worst<.1,`ice → shore: no jump in the floor (worst ${(worst*100).toFixed(1)} cm per 10 cm)`);
  ok(!steep,`ice → shore: no too-steep step${steep?` at (${steep[0].toFixed(1)},${steep[1].toFixed(1)})`:''}`);}
state.ice=.85;ok(C.blocked(cx,cz,0),'thawing ice (0.85): blocked again');
state.ice=0;

console.log(fails?`${fails} FAILURES`:'ALL OK');
process.exit(fails?1:0);
