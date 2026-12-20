// Things that stand on the ground really stand on the *rendered* ground: the terrain mesh (terrain.js) is a grid of linear triangles
// over heightAt (world.js meshHeight), coarse on phones (6.7 m cells), so a piece put on heightAt floats where the mesh lies below
// it and sinks in where it lies above. Loads the real scene in headless Chromium (DevTools protocol, no npm packages), then checks
// every mesh marked with onGround (world.js), instance by instance, against meshHeight:
//   'base' (walls, posts, trunks): every vertex of its flat bottom (model space) at or below the ground — no gap under any side
//   'rest' (stones, logs): at least one vertex at or below the ground — it touches
//   and at least `show` of its height above the ground (default half) — not buried; scattered rocks and pebbles may sink in (show 0)
// Usage: node tools/ground-check.mjs [--mobile]   (--mobile: phone viewport → isMobile, the coarse grid and phone instance counts)
// Needs a Chromium/Chrome: $CHROME, else Playwright's download (~/.cache/ms-playwright), else chromium / google-chrome on the PATH;
// and the network (three.js comes from cdnjs).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import {spawn,execFileSync} from 'node:child_process';

const mobile=process.argv.includes('--mobile');
const root=path.resolve(path.dirname(url.fileURLToPath(import.meta.url)),'..','web');
const TOL=.03;   // m a 'base' bottom / a 'rest' piece may hover
// pieces the check must find (onGround name → at least one in the scene), so a lost mark cannot pass silently
const NEED=['yurt wall','yurt platform','fire pit stone','fire pit log','fence post','tree trunk','rock','driftwood','path post','cairn','bank rock','pebble'];

// ---------- static server for web/ ----------
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));
  const f=p.endsWith(path.sep)?path.join(p,'index.html'):p;
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const appUrl=`http://127.0.0.1:${server.address().port}/`;

// ---------- headless Chromium over the DevTools protocol ----------
function findChrome(){
  if(process.env.CHROME)return process.env.CHROME;
  const pw=path.join(os.homedir(),'.cache','ms-playwright');
  if(fs.existsSync(pw))for(const d of fs.readdirSync(pw).filter(d=>/^chromium-\d+$/.test(d)).sort().reverse())
    for(const sub of ['chrome-linux64/chrome','chrome-linux/chrome','chrome-mac/Chromium.app/Contents/MacOS/Chromium','chrome-win/chrome.exe']){
      const f=path.join(pw,d,sub);if(fs.existsSync(f))return f;}
  for(const n of ['chromium','chromium-browser','google-chrome','google-chrome-stable'])
    try{return execFileSync('which',[n]).toString().trim();}catch{}
  return null;}
const bin=findChrome();
if(!bin){console.log('FAIL no Chromium found (set CHROME=/path/to/chrome)');process.exit(1);}
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'ground-check-'));
const chrome=spawn(bin,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${prof}`,'--no-first-run','--no-default-browser-check',
  '--no-sandbox','--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','about:blank'],{stdio:['ignore','ignore','pipe']});
const done=code=>{try{chrome.kill();}catch{}server.close();try{fs.rmSync(prof,{recursive:true,force:true});}catch{}process.exit(code);};
const wsUrl=await new Promise((res,rej)=>{let buf='';const t=setTimeout(()=>rej(new Error('Chromium did not start')),30000);
  chrome.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(t);res(m[1]);}});
  chrome.on('exit',c=>rej(new Error('Chromium exited '+c+'\n'+buf.split('\n').slice(0,3).join('\n'))));}).catch(e=>{console.log('FAIL '+e.message);done(1);});
const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const pend=new Map(),errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const [res,rej]=pend.get(m.id);pend.delete(m.id);m.error?rej(new Error(m.error.message)):res(m.result);}
  else if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
const cdp=(method,params={},sessionId)=>new Promise((res,rej)=>{pend.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params,sessionId}));});
const {targetId}=await cdp('Target.createTarget',{url:'about:blank'});
const {sessionId:S}=await cdp('Target.attachToTarget',{targetId,flatten:true});
await cdp('Runtime.enable',{},S);
await cdp('Emulation.setDeviceMetricsOverride',mobile?{width:400,height:800,deviceScaleFactor:1,mobile:true}:{width:1280,height:800,deviceScaleFactor:1,mobile:false},S);
if(mobile)await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5},S);
await cdp('Page.navigate',{url:appUrl},S);

// ---------- the check, in the page ----------
const PAGE=`(async()=>{
  for(let i=0;i<720&&!window.__lichtung;i++)await new Promise(r=>setTimeout(r,250));
  if(!window.__lichtung)return {error:'the app did not finish loading in 3 min'};
  const T=await import('/js/three.js'),W=await import('/js/world.js'),{scene}=await import('/js/renderer.js'),U=await import('/js/util.js');
  scene.updateMatrixWorld(true);
  const by={},A=new T.Matrix4(),I=new T.Matrix4(),v=new T.Vector3();
  scene.traverse(o=>{const g=o.userData.ground;if(!g||!o.geometry)return;
    const p=o.geometry.attributes.position;let y0=1e9;for(let i=0;i<p.count;i++)y0=Math.min(y0,p.getY(i));
    const b=by[g.name]||(by[g.name]={kind:g.kind,show:g.show,n:0,bad:[],worstGap:-1e9,worstShow:1e9});
    for(let k=0;k<(o.isInstancedMesh?o.count:1);k++){
      if(o.isInstancedMesh){o.getMatrixAt(k,I);A.multiplyMatrices(o.matrixWorld,I);}else A.copy(o.matrixWorld);
      let foot=-1e9,low=1e9,top=-1e9,ya=1e9,yb=-1e9;
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(A);const c=v.y-W.meshHeight(v.x,v.z);
        low=Math.min(low,c);top=Math.max(top,c);ya=Math.min(ya,v.y);yb=Math.max(yb,v.y);if(p.getY(i)<=y0+.01)foot=Math.max(foot,c);}
      const gap=g.kind==='base'?foot:low,show=top/Math.max(1e-6,yb-ya);
      b.n++;b.worstGap=Math.max(b.worstGap,gap);b.worstShow=Math.min(b.worstShow,show);
      if(gap>${TOL}||(g.show>0&&show<g.show))b.bad.push([+A.elements[12].toFixed(1),+A.elements[14].toFixed(1),+gap.toFixed(2),+show.toFixed(2)]);}});
  return {mobile:U.isMobile,TSEG:W.TSEG,by};})()`;
let res;
try{res=(await cdp('Runtime.evaluate',{expression:PAGE,awaitPromise:true,returnByValue:true,timeout:240000},S)).result.value;}
catch(e){res={error:e.message};}
if(!res||res.error){console.log('FAIL '+(res?.error||'no result')+(errs.length?'\n  page errors: '+errs.slice(0,3).join('\n  '):''));done(1);}

let fails=0;
const ok=(cond,msg)=>{console.log((cond?'OK   ':'FAIL ')+msg);if(!cond)fails++;};
ok(res.mobile===mobile,`the page runs as ${mobile?'phone':'desktop'} (isMobile ${res.mobile}, terrain grid ${res.TSEG})`);
ok(!errs.length,`no page errors${errs.length?': '+errs[0]:''}`);
for(const name of NEED)ok(res.by[name]?.n>0,`marked on the ground: ${name} (${res.by[name]?.n||0})`);
for(const [name,b] of Object.entries(res.by)){
  const what=b.kind==='base'?'no gap under its bottom':'touches the ground';
  ok(!b.bad.length,`${name} ×${b.n}: ${what}${b.show?`, ${b.show*100}% of it above the ground`:''} — worst gap ${b.worstGap.toFixed(2)} m, worst shown ${(b.worstShow*100).toFixed(0)}%`+
    (b.bad.length?`\n       ${b.bad.length} off, e.g. [x, z, gap m, shown] `+b.bad.slice(0,4).map(a=>JSON.stringify(a)).join(' '):''));}
console.log(fails?`${fails} FAILURES`:'ALL OK');
done(fails?1:0);
