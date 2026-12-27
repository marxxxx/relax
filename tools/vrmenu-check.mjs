// Checks for web/js/gazemenu.js (VR feet look + gaze menu: pure state machines and layout) — no test runner in this repo, this script is the suite.
// Usage: node tools/vrmenu-check.mjs
import path from 'node:path';
import url from 'node:url';
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..');
const imp=f=>import(url.pathToFileURL(path.join(root,f)).href);
const G=await imp('web/js/gazemenu.js'),{W}=await imp('web/js/state.js');
const {FEET_Y,REARM_Y,FEET_T,PICK_T,AWAY_T,CLOSE,mkFeet,feet,ITEMS,hitItem,mkPick,pick,CH}=G;

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
const DT=.1;
// frames: list of dirY; returns the 1-based frame numbers that fired
const runF=(s,ys)=>{const out=[];ys.forEach((y,i)=>{if(feet(s,y,DT))out.push(i+1);});return out;};
const rep=(n,v)=>Array.from({length:n},()=>v);

// ---------- constants ----------
ok(Math.abs(FEET_Y-Math.sin(-60*Math.PI/180))<.001,`FEET_Y = sin(-60°) (${FEET_Y})`);
ok(Math.abs(REARM_Y-Math.sin(-50*Math.PI/180))<.001,`REARM_Y = sin(-50°) (${REARM_Y})`);
ok(FEET_T===1.5&&PICK_T===1&&AWAY_T===3&&CLOSE===-2,`FEET_T 1.5, PICK_T 1, AWAY_T 3, CLOSE -2`);

// ---------- feet look ----------
{const f=runF(mkFeet(),rep(30,-.95));ok(f.length===1&&f[0]>=15&&f[0]<=16,`feetFires: looking down fires once at frame 15–16 (${f})`);}
{const f=runF(mkFeet(),[...rep(10,-.95),-.5,...rep(10,-.95)]);ok(f.length===0,`feetResetAbove: looking up resets the progress (${f})`);}
{const s=mkFeet(),f=runF(s,[...rep(10,-.95),-.8,...rep(10,-.95)]);ok(f.length===0,`feetBandResets: a frame in the hysteresis band resets the progress (${f})`);}
{const s=mkFeet();runF(s,rep(16,-.95));const f=runF(s,[-.8,...rep(20,-.95)]);ok(f.length===0,`feetBandNoRearm: the band does not re-arm after a fire (${f})`);}
{const f=runF(mkFeet(),rep(60,-.95));ok(f.length===1,`feetNoRefire: holding the look fires only once (${f})`);}
{const s=mkFeet(),f0=runF(s,rep(16,-.95)),f=runF(s,[-.7,...rep(16,-.95)]);ok(f0.length===1&&f.length===1,`feetRearm: looking up past REARM_Y re-arms (${f0} / ${f})`);}
{const s=mkFeet();let pOk=true;for(let i=0;i<40;i++){feet(s,i%7?-.95:-.3,DT);if(s.p<0||s.p>1)pOk=false;}ok(pOk,`feetRange: progress stays in 0..1`);}

// ---------- button dwell ----------
const runP=(s,fr)=>{const out=[];fr.forEach(([i,en],k)=>{const r=pick(s,i,en,DT);if(r!==-1)out.push([k+1,r]);});return out;};
{const f=runP(mkPick(),rep(20,[3,true]));ok(f.length===1&&f[0][1]===3&&f[0][0]>=10&&f[0][0]<=11,`pickFires: 1 s on one button fires it at frame 10–11 (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),[...rep(8,[3,true]),...rep(10,[4,true])]);ok(f.length===1&&f[0][1]===4&&f[0][0]>=18,`pickSwitchResets: another button restarts the dwell (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),rep(30,[2,false]));ok(f.length===0,`pickDisabled: a disabled button never fires (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),rep(40,[5,true]));ok(f.length===1,`pickLock: no second fire while staying on the button (${JSON.stringify(f)})`);}
{const s=mkPick();runP(s,rep(11,[5,true]));const f=runP(s,[[-1,false],...rep(11,[5,true])]);ok(f.length===1&&f[0][1]===5,`pickRefire: fires again after leaving and coming back (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),rep(40,[-2,false]));ok(f.length===1&&f[0][1]===CLOSE&&f[0][0]>=30&&f[0][0]<=31,`away: 3 s off the panel returns CLOSE once (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),rep(50,[-1,false]));ok(f.length===0,`awayOnPanel: on the panel but on no button never closes (${JSON.stringify(f)})`);}
{const f=runP(mkPick(),[...rep(20,[-2,false]),[0,false],...rep(20,[-2,false])]);ok(f.length===0,`awayResets: coming back to the panel restarts the away timer (${JSON.stringify(f)})`);}

// ---------- layout ----------
const ids=t=>ITEMS.filter(it=>it.type===t).map(it=>it.id);
ok(JSON.stringify(ids('w'))===JSON.stringify(Object.keys(W)),`weather items = the presets of W (${ids('w')})`);
ok(JSON.stringify(ids('a'))===JSON.stringify(['fox','deer','horse','sheep','bird','gull','dolphin']),`animal items = fox deer horse sheep bird gull dolphin (${ids('a')})`);
ok(JSON.stringify(ids('x'))===JSON.stringify(['off','close']),`action items = off close (${ids('x')})`);
ok(JSON.stringify(ids('t'))===JSON.stringify(['aurora']),`toggle items = aurora (${ids('t')})`);
ok(ITEMS.some(it=>it.id==='aurora'&&it.type==='t'&&it.label==='Aurora'&&it.icon==='🌌'),`aurora toggle uses the desktop label and icon`);
ok(ITEMS.every(it=>it.label&&it.x>=0&&it.y>=0&&it.x+it.w<=1024&&it.y+it.h<=CH),`every item has a label and lies inside the 1024×${CH} canvas`);
{let ov=0;for(let a=0;a<ITEMS.length;a++)for(let b=a+1;b<ITEMS.length;b++){const p=ITEMS[a],q=ITEMS[b];
  if(p.x<q.x+q.w&&q.x<p.x+p.w&&p.y<q.y+q.h&&q.y<p.y+p.h)ov++;}ok(ov===0,`no two items overlap (${ov})`);}
ok(ITEMS.every((it,i)=>hitItem((it.x+it.w/2)/1024,(it.y+it.h/2)/CH)===i),`hitItem at each item's centre returns that item`);
ok(hitItem(.002,.002)===-1&&hitItem(.5,.03)===-1,`hitItem in a corner / on the title returns -1`);

console.log(fails?`${fails} check(s) failed`:'all checks passed');
process.exit(fails);
