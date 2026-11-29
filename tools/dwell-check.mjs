// Checks for web/js/dwell.js (gaze-dwell teleport state machine) — no test runner in this repo, this script is the suite.
// Usage: node tools/dwell-check.mjs
import path from 'node:path';
import url from 'node:url';
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const {DWELL,mkDwell,dwell,disarm}=await import(url.pathToFileURL(path.join(root,'web/js/dwell.js')).href);

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
// unit gaze vector pitched down 40°, turned deg° in yaw
const v=deg=>{const p=-40*Math.PI/180,y=deg*Math.PI/180;return {x:-Math.sin(y)*Math.cos(p),y:Math.sin(p),z:-Math.cos(y)*Math.cos(p)};};
const DT=.1;
// run frames: list of [on,d]; returns frame numbers (1-based, continuing from s.n) that fired; checks p range
let rangeOk=true;
const run=(s,frames)=>{const out=[];for(const [on,d] of frames){s.n=(s.n||0)+1;const f=dwell(s,on,d,DT);
  if(s.p<0||s.p>1)rangeOk=false;if(f){out.push(s.n);if(s.p!==0)rangeOk=false;}}return out;};
const rep=(n,on,d)=>Array.from({length:n},()=>[on,d]);

ok(DWELL===1.5,`DWELL = 1.5 s (${DWELL})`);
{const s=mkDwell(),f=run(s,rep(30,true,v(0)));
  ok(f.length===1&&f[0]>=15&&f[0]<=16,`firesAfterDwell: fires once at frame 15–16 (${f})`);}
{const s=mkDwell(),f=run(s,[...rep(10,true,v(0)),[false,v(0)],...rep(10,true,v(0))]);
  ok(f.length===0,`offResets: off frame resets the countdown (${f})`);}
{const s=mkDwell(),f=run(s,Array.from({length:16},(_,i)=>[true,v(i%2?2:0)]));
  ok(f.length===1,`jitterKeepsCounting: 2° wobble still fires within 16 frames (${f})`);}
{const s=mkDwell(),f=run(s,[...rep(10,true,v(0)),...rep(20,true,v(6))]);
  ok(f.length>=1&&f[0]>=25&&f[0]<=26,`moveResets: 6° move restarts the countdown, fires at frame 25–26 (${f})`);}
{const s=mkDwell(),f=run(s,rep(66,true,v(0)));
  ok(f.length===1,`noRefireWhileStill: no second jump while the head stays still (${f})`);}
{const s=mkDwell(),f0=run(s,rep(16,true,v(0))),n=s.n,f=run(s,[...rep(3,false,v(6)),...rep(16,true,v(6))]);
  ok(f0.length===1&&f.length===1&&f[0]<=n+3+16,`rearmAfterMove: re-arms during the fade (on=false), fires again (${f0} / ${f})`);}
{const s=mkDwell(),f0=run(s,rep(5,true,v(0)));disarm(s);const f1=run(s,rep(50,true,v(0))),n=s.n,f2=run(s,[[true,v(6)],...rep(16,true,v(6))]);
  ok(f0.length===0&&f1.length===0,`disarmLikeFire: no jump while still after disarm (${f0} / ${f1})`);
  ok(f2.length===1&&f2[0]<=n+1+16,`disarmLikeFire: one move re-arms, fires within 16 frames (${f2})`);}
ok(rangeOk,'progressRange: p stays in [0,1] and is 0 right after every fire');

console.log(fails?`${fails} FAILURES`:'ALL OK');
process.exit(fails?1:0);
