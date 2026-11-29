# Gaze-Dwell Teleport Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In VR, keeping the gaze on walkable ground for 1.5 s fills the target ring and teleports there. Moving the gaze away resets the countdown, and a landing never chain-triggers the next jump.

**Architecture:** A pure state machine `web/js/dwell.js` (no THREE, no DOM) counts the dwell time and tracks the gaze direction. A Node script `tools/dwell-check.mjs` tests it. `xr.js` feeds it every frame with `aim===1` and the gaze direction. It draws the progress as an arc on a second ring mesh with a small `ShaderMaterial`, and calls the existing `go()` when the dwell completes.

**Tech Stack:** three.js 0.187 (via `./three.js`), plain ES modules, Node 24 for the check script, Playwright MCP for the in-browser check.

**Spec:** `docs/superpowers/specs/2026-11-29-gaze-teleport-design.md`

## Global Constraints

- Dwell time **1.5 s**. Reset cone **4°** (cos 4° compared with the dot product of unit gaze vectors). A red ring (`aim===2`) and no aim (`aim===0`) never fill.
- After any teleport (dwell or tap), the next countdown arms only after the gaze has moved > 4° from its direction at that moment.
- Tap keeps working unchanged: ground → immediate teleport, otherwise next viewpoint.
- Viewpoint switching stays tap-only. No change outside VR.
- Branch `21_gaze_teleport` (on top of `20_three_update`). The new module gets a `<link rel="modulepreload" href="js/dwell.js">` in `web/index.html`. Imports use the form `from './x.js'`. No `rnd()` calls, no `main.js` import-order change: `dwell.js` is imported only by `xr.js`.
- HUD mesh conventions as in `xr.js` `mk()`: `depthTest:false`, `depthWrite:false`, `fog:false`, `toneMapped:false`, `transparent`, `frustumCulled=false`. The fill ring gets `renderOrder` 991 (above the ring's 990).
- Dense code style, German UI text.

## Review Focus

- **Chain teleport after landing:** the head pose stays the same across a teleport, so the gaze still hits ground in front. Expect no second jump while the head stays still. Task 1 test `noRefireWhileStill`; Task 2 browser check step 5.
- **Head jitter on far ground:** a 2° wobble must not reset the countdown. Task 1 test `jitterKeepsCounting`.
- **The fade window:** during the teleport fade `aim` is 0. The disarmed state must still track head movement there, and re-arm without needing `on`. Task 1 test `rearmAfterMove` drives it with `on=false`.
- **Leaving VR mid-countdown, then re-entering:** the ring must start empty. Task 2 step 3 resets the dwell state in `leave()`.
- **Tap during a countdown:** the tap teleports, and the dwell must not fire a second jump right after landing. Task 1 test `disarmLikeFire`; `onSelect` calls `disarm`.

---

### Task 1: Dwell state machine + Node check

**Files:**
- Create: `web/js/dwell.js`
- Create: `tools/dwell-check.mjs`

**Interfaces:**
- Produces (in `web/js/dwell.js`):
  - `export const DWELL=1.5, COS=Math.cos(4*Math.PI/180);`
  - `export const mkDwell=()=>({p:0,a:null,armed:true});` holds `p` (progress 0…1), `a` (reference direction `{x,y,z}` or null) and `armed`.
  - `export function dwell(s,on,d,dt)` returns `true` exactly on the frame the dwell completes. `on` is a boolean: the aim is walkable ground. `d` is a unit gaze vector `{x,y,z}` (copied, never kept by reference). `dt` is in seconds. Behaviour:
    - When disarmed: if `s.a` is null, set it to `d`. If `dot(d,s.a)<COS`, set `armed=true` and `a=null`. `p=0`. Return false. This runs whatever `on` is.
    - When armed and `!on`: `p=0`, `a=null`, return false.
    - When armed and on: if `a` is null or `dot(d,a)<COS`, set `a=d` and `p=0`. Then `p+=dt/DWELL`. If `p>=1`, call `disarm(s)` with `a=d` and return true.
  - `export function disarm(s)` sets `p=0`, `armed=false`, `a=null`. The next `dwell` call captures the reference direction.

- [ ] **Step 1: Write `tools/dwell-check.mjs` with these tests** (same `ok(cond,msg)`/exit-code style as `tools/world-check.mjs`; vectors from a helper `v(deg)` = unit vector pitched down 40° and turned `deg` degrees in yaw; every frame `dt=.1`):
  - `firesAfterDwell`: 14 frames on, steady → never true; within frames 15–16 → true exactly once.
  - `offResets`: 10 frames on, 1 frame off, 10 frames on → never true.
  - `jitterKeepsCounting`: alternate `v(0)`/`v(2)` on → true within 16 frames.
  - `moveResets`: 10 frames `v(0)`, then `v(6)`: no true before frame 10+15; true by frame 10+16.
  - `noRefireWhileStill`: fire once, then 50 frames steady on → never true again.
  - `rearmAfterMove`: fire at `v(0)`, 3 frames `v(6)` with `on=false` (fade), then `v(6)` on → true within 16 frames.
  - `disarmLikeFire`: `disarm(s)` after 5 frames, then 50 frames steady on → never true; one frame `v(6)` then steady → true within 16 frames.
  - `progressRange`: `s.p` stays within [0,1] in every test and is 0 right after every true.
- [ ] **Step 2: Run `node tools/dwell-check.mjs`.** Expected: fails with an import error (`dwell.js` missing).
- [ ] **Step 3: Implement `web/js/dwell.js`** exactly per the Interfaces (a header comment in English; dense style).
- [ ] **Step 4: Run `node tools/dwell-check.mjs`.** Expected: all `OK`, exit 0. Also run `node tools/world-check.mjs`: ALL OK.
- [ ] **Step 5: Commit.**
  ```bash
  git add web/js/dwell.js tools/dwell-check.mjs
  git commit -m "feat(vr): dwell state machine for gaze teleport, with node check"
  ```

### Task 2: Wire it into VR: fill ring, teleport, hint

**Files:**
- Modify: `web/js/xr.js` (imports; HUD meshes after `ring`; `onSelect`; `updateXR`; `enter` hint; `leave`)
- Modify: `web/index.html` (modulepreload `js/dwell.js`)
- Modify: `AGENTS.md` (VR paragraph, Input sentence)

**Interfaces:**
- Consumes: `mkDwell`, `dwell`, `disarm` from Task 1.
- Produces: `HUD.fill` (the fill-ring mesh, exported via the existing `HUD` object). Its material has `uniforms.uP.value` (0…1) for checks.

- [ ] **Step 1: Write the browser check (RED).** Use Playwright `browser_run_code_unsafe` against `python3 -m http.server -d web 8000` (or any no-cache server). Load `http://localhost:8000/` with no savegame and wait for `#loader.gone`, then evaluate:
  ```js
  const {rig,camera}=await import('/js/renderer.js'),X=await import('/js/xr.js'),{player,setMode,state}=window.__lichtung;
  setMode('fp');state.xr=true;rig.add(camera);camera.position.set(0,0,0);camera.rotation.set(-.9,0,0);   // what enter() does; head looks down
  const p0=[player.x,player.z];await new Promise(r=>setTimeout(r,800));const mid=X.HUD.fill?.material.uniforms.uP.value;
  await new Promise(r=>setTimeout(r,1600));const p1=[player.x,player.z];
  await new Promise(r=>setTimeout(r,2500));const p2=[player.x,player.z];
  camera.rotation.set(-.9,.15,0);await new Promise(r=>setTimeout(r,2400));const p3=[player.x,player.z];
  ({mid,moved1:Math.hypot(p1[0]-p0[0],p1[1]-p0[1]),still:Math.hypot(p2[0]-p1[0],p2[1]-p1[1]),moved3:Math.hypot(p3[0]-p2[0],p3[1]-p2[1])})
  ```
  Expected now: `mid` undefined and `moved1` 0 (no dwell yet).
- [ ] **Step 2: Add the fill ring in `xr.js`.** Right after `ring`, create a `RingGeometry(.17,.25,48).rotateX(-Math.PI/2)` mesh with a `ShaderMaterial`. Uniforms are `uP` and `uCol` (white). The fragment shader draws the pixel when `fract(atan(pos.x,-pos.z)/6.2832+1.0)<=uP`, using the ring's local position passed as a varying, so it fills clockwise from 12 o'clock seen from above. Opacity is .95, with HUD conventions from Global Constraints. Add it to the scene and as `HUD.fill`. Import `{mkDwell,dwell,disarm}` from `./dwell.js` and keep `const dw=mkDwell()`.
- [ ] **Step 3: Drive it per frame and on the edges.**
  - In `updateXR`, after `aim=fd?0:gaze();`: `if(dwell(dw,aim===1,dir,dt))go([hit.x,hit.z,hit.y]);` (`dir` is the gaze unit vector already filled by `gaze()`. When `fd` is set, `gaze()` is not called, so refresh `dir` with `camera.getWorldDirection(dir)` first so the disarmed state can track the head during the fade.)
  - The fill ring follows the ring's position and scale. It is visible when `aim===1&&dw.p>0`, with `uP=dw.p`.
  - `onSelect`: call `disarm(dw)` when it teleports to ground.
  - `leave()`: `Object.assign(dw,mkDwell())` and hide `HUD.fill`, alongside the other HUD meshes.
- [ ] **Step 4: Hint text.** In `enter()`, `say('Boden anschauen: Ring füllt sich → Sprung\nGeradeaus schauen + tippen: nächster Ort',8)`. Update the file's header comment line about input accordingly.
- [ ] **Step 5: Run the Step 1 check (GREEN).** Expected: `mid` between .3 and .75, `moved1` > .5 (teleported), `still` < .01 (no chain jump while the head stays still), `moved3` > .5 (re-armed after turning ~8.6°, teleported again). The console has no errors. Then evaluate `X.onSelect()` while the ring is half full and confirm exactly one jump within 3 s (tap + disarm).
- [ ] **Step 6: Add `<link rel="modulepreload" href="js/dwell.js">`** in `web/index.html` (alphabetical among the local preloads). Update `AGENTS.md` VR paragraph: "Input: gaze at walkable ground for 1.5 s (ring fills, `dwell.js`) or tap = teleport; otherwise tap = next viewpoint (`VIEWS`)". Add `node tools/dwell-check.mjs` to the Development section next to `world-check`, if that section mentions it, else under Development as a one-liner.
- [ ] **Step 7: Verify nothing else changed.** `node tools/world-check.mjs` ALL OK, `node tools/dwell-check.mjs` all OK, and the page loads with no console errors outside VR.
- [ ] **Step 8: Commit.**
  ```bash
  git add web/js/xr.js web/index.html AGENTS.md
  git commit -m "feat(vr): teleport by gazing at the ground — ring fills over 1.5 s"
  ```
