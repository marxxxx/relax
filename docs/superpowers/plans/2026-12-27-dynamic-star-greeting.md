# Dynamic Star Greeting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A magic stone by the lake opens a German pop-up where the player enters text; at night the stars spell that text. Fresh start: no greeting. Text persists in the savegame and can be re-edited or deleted at the stone.

**Architecture:** Approach A from the spec: a new no-`rnd()` side-effect module `web/js/stone.js` (stone mesh + proximity trigger + DOM pop-up logic) calls `setGreeting(text)` in `stargreet.js`, whose one-time canvas build becomes a re-runnable `buildGreeting(text)`. The text lives on `state.greet` and is persisted by `save.js`. While the pop-up is open, `state.uiOpen` suspends walk/look input in `controls.js`.

**Tech Stack:** plain ES modules in the browser (no build step), three.js 0.187 via the import map, DOM/CSS UI, node check scripts in `tools/` (no npm packages; headless Chromium over raw CDP), e2e driven by a scratchpad node script modeled on `tools/ground-check.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-27-dynamic-star-greeting-design.md`

## Global Constraints

- No build step, no package manager; everything ships in `web/` as plain ES modules.
- Imports in the form `from './x.js'` (single quotes, relative, `.js`) so the Pages cache-busting `sed` matches; never import `'three'` directly — use `import * as THREE from './three.js'`.
- New and edited modules use **no `rnd()`** — the seeded world layout must not reshuffle. New module goes into `index.html` as `<link rel="modulepreload">` (import map stays before all preloads).
- UI text is German; code style is dense and compact (multiple statements per line, short names, `// ---------- section ----------` headers).
- The stone is marked `onGround` and gets a `CIRCLES` collider; `tools/ground-check.mjs` must pass.
- Input text: one line, trimmed, max 24 chars; assigned via `.value`, never `innerHTML`.
- E2E evidence (screenshots) stays outside the repo; the e2e script itself is a scratchpad artifact (`/tmp/greet-e2e.mjs`), not committed.

## Review Focus

1. **Fresh profile or old save without a `greet` field** → no greeting, no console errors, no shooting stars at night. Test: Task 1 e2e (fresh profile at night) + Task 2 e2e (crafted save without `greet`).
2. **Whitespace-only input** → Ja is disabled, nothing is set. Test: Task 3 e2e step.
3. **Re-arm and pre-fill** → standing still does not reopen the pop-up; leaving past 3.5 m and returning reopens it pre-filled; Löschen is visible only when a greeting exists. Test: Task 3 e2e steps.
4. **Input suspension** → while the pop-up is open, W and look-drag do not move or turn the player; Esc closes without setting. Test: Task 3 e2e steps.
5. **Non-eligible modes** → orbit mode, XR, riding: no pop-up; a set greeting still renders in VR. Test: Task 3 e2e steps.

---

### Task 1: Dynamic greeting core (`stargreet.js`, `state.js`)

**Files:**
- Modify: `web/js/state.js`
- Modify: `web/js/stargreet.js`
- Modify: `web/js/main.js` (debug handle only)
- Test: `/tmp/greet-e2e.mjs` (scratchpad, CDP harness modeled on `tools/ground-check.mjs`: static server for `web/`, headless Chromium, `Runtime.evaluate`, `Page.captureScreenshot` into `/tmp/shots/`)

**Interfaces:**
- Consumes: `state` from `state.js`; existing `skyU`, `WU`, `hash`, `smooth`, `isMobile`.
- Produces: `setGreeting(text)` export from `stargreet.js`; `state.greet` (string, `''` = no greeting); `STARGREET.count` (live getter, current text-star count); `STARGREET.U` (uniforms, for tests). Later tasks: `save.js` calls `setGreeting` on restore; `stone.js` calls it from the pop-up.

- [ ] **Step 1: Write the failing e2e test** in `/tmp/greet-e2e.mjs`. Assertions for this task:
  - fresh profile, set `__lichtung.state.hour=23`, wait 15 s → `__lichtung.state.greet===''`, `__lichtung.sg.STARGREET.count===0`, `__lichtung.sg.STARGREET.U.uForm.value===0` (no shooting stars without a greeting).
  - `__lichtung.sg.setGreeting('Hallo')` → `STARGREET.count>0`; wait 14 s at night → `U.uForm.value>0.95`; screenshot `/tmp/shots/t1-formed.png` shows the spelled text.
  - `__lichtung.sg.setGreeting('')` → wait 8 s → `U.uForm.value===0` and `STARGREET.count===0` (drifted out and cleared).
  - auto-fit: `setGreeting('WWWWWWWWWWWWWWWWWWWWWWWW')` (24 wide chars) → screenshot `/tmp/shots/t1-wide.png`, line stays inside the sky span (visual check).

- [ ] **Step 2: Run it to verify it fails.** Serve `web/` (the script starts its own server like ground-check does) and run `node /tmp/greet-e2e.mjs`. Expected: FAIL — `__lichtung.sg` is undefined / `setGreeting` not a function.

- [ ] **Step 3: Implement in `web/js/state.js`.** Add `greet:''` to the `state` object literal.

- [ ] **Step 4: Implement the refactor in `web/js/stargreet.js`.**
  - Add `import {state} from './state.js'`.
  - Remove: `L1`/`L2`, the line-2 measures (`w2`,`wEl`,`wI`,`xh`), the second `fillText`, the second `sample(...)` call, the big-star `star(bx,by,2,n++)`, and from the shaders the golden `kind>0.5` branch, the big-star `kind>1.5` branch (vertex) and the `vKind>1.5&&vKind<2.5` extra-rays block plus the now-unused `vKind` varying (fragment).
  - Keep the canvas (2048×640), `B1=170`, `F1=150`, `FONT`, `TOP/BOT/K`, `toT`, `AZ/EL/C/RV/UV` unchanged so the angular mapping stays identical; the single line is drawn at baseline `B1`.
  - Turn the build into `buildGreeting(text)`: reset `T/S/P` (`*.length=0`) and `n=0`; `g.clearRect(...)`; if `text`: measure at `F1`, compute `F=Math.max(60,Math.min(F1,F1*1700/w))` (1700 = max line width in canvas px), set `g.font=FONT(F)`, `g.fillText(text,(cv.width-wF)/2,B1)`; re-read `px=g.getImageData(...)` (make `px` a `let` reassigned here); if `text`: `sample(0,cv.height,ST,0)`; then append the meteors (existing MET/MK loop, unchanged); refill all four geometry attributes (`position` with `T.length/2*3` floats so the draw count is right, `aT`,`aS`,`aP`); set the module-level `nText=n`.
  - Simplify `star()` to text stars only: `u=(tx/.9+.5)*.7`, ghost loop `for(let l=0;l<=GH;l++)`.
  - `export function setGreeting(text)`: `const t=(text||'').trim().slice(0,24); state.greet=t;` if `t`: `buildGreeting(t); U.uForm.value=0; pendingClear=false;` else: `pendingClear=true;` and if `U.uForm.value<=0` clear immediately (`buildGreeting(''); pendingClear=false;`).
  - `updateStarGreet(dt)`: gate assembly on the greeting — `if(state.greet){if(night>.6)up=true;else if(night<.35)up=false;}else up=false;`; after advancing `uForm`: `if(pendingClear&&U.uForm.value<=0){buildGreeting('');pendingClear=false;}`; visibility: `pts.visible=U.uVis.value>.002&&nText>0;` (rest unchanged).
  - Export: module-level `let nText=0` and `export const STARGREET={U,get count(){return nText;}}` (getter avoids the TDZ when `buildGreeting('')` runs at import).
  - At import, call `buildGreeting('')` once (meteors only, count 0, hidden).

- [ ] **Step 5: Expose for tests in `web/js/main.js`.** Add `sg:SG` to the `window.__lichtung` object.

- [ ] **Step 6: Run the e2e test to verify it passes.** Run: `node /tmp/greet-e2e.mjs`. Expected: all Task-1 assertions pass; screenshots in `/tmp/shots/` show the spelled text and the wide-text auto-fit. Also confirm the page loads with no console errors (the script fails on pageerror/console.error).

- [ ] **Step 7: Commit.**

```bash
git add web/js/state.js web/js/stargreet.js web/js/main.js
git commit -m "feat(sky): star greeting text is dynamic — setGreeting(text), one auto-fit line, none at start"
```

### Task 2: Persistence (`save.js`)

**Files:**
- Modify: `web/js/save.js`
- Test: `/tmp/greet-e2e.mjs` (extended)

**Interfaces:**
- Consumes: `setGreeting(text)` and `state.greet` from Task 1.
- Produces: `greet` field in the savegame JSON; restored greeting on load.

- [ ] **Step 1: Write the failing e2e steps.** Assertions:
  - `__lichtung.sg.setGreeting('Bleib')`, wait 1.5 s (save interval), reload the page → `__lichtung.state.greet==='Bleib'` and `__lichtung.sg.STARGREET.count>0`.
  - crafted old save: `localStorage.setItem('savegame', JSON.stringify({player:{mode:'orbit',x:2,z:2},weather:{preset:'klar'},time:{hour:12,real:new Date().toISOString()}}))` (no `greet`), reload → no page error, `state.greet===''`, `STARGREET.count===0`.
  - click `#resetBtn` (Neu beginnen), wait for reload → `state.greet===''`.

- [ ] **Step 2: Run to verify it fails.** Expected: FAIL — `state.greet` is not persisted (empty after reload).

- [ ] **Step 3: Implement in `web/js/save.js`.** Add `import {setGreeting} from './stargreet.js'`. In `writeSave()` add `greet:state.greet,` to the saved object. In the restore block (after the `state.aurora` line) add: `if(typeof S.greet==='string'&&S.greet.trim())setGreeting(S.greet);`. The reset button already removes the whole key — no change.

- [ ] **Step 4: Run the e2e test to verify it passes.** Run: `node /tmp/greet-e2e.mjs`. Expected: Task-1 and Task-2 assertions all pass.

- [ ] **Step 5: Commit.**

```bash
git add web/js/save.js
git commit -m "feat(save): persist the star greeting text in the savegame"
```

### Task 3: Magic stone and pop-up (`stone.js`, `index.html`, `style.css`, `controls.js`, `main.js`, `state.js`)

**Files:**
- Create: `web/js/stone.js`
- Modify: `web/index.html`, `web/css/style.css`, `web/js/controls.js`, `web/js/main.js`, `web/js/state.js`
- Test: `/tmp/greet-e2e.mjs` (extended)

**Interfaces:**
- Consumes: `player` from `controls.js`, `state` from `state.js`, `setGreeting` from `stargreet.js`, `add` from `cabin.js`, `footY`/`onGround`/`heightAt`/`LAKE` from `world.js`, `CIRCLES` from `collision.js`, `skyU` from `sky.js`, `std`/`weatherize` from `materials.js`, `$` from `util.js`, `scene` from `renderer.js`.
- Produces: `STONE={x:17.5,z:-14.0}` (fixed shore spot, tree-free: trees avoid `LAKE.r*1.55`; ground mesh ≈ −0.45 vs water −1, slope 0.17, pathDist ≈ 13.8) and `updateStone(dt)`. `state.uiOpen` (bool) read by `controls.js`.

- [ ] **Step 1: Write the failing e2e steps.** Assertions (driver: `__lichtung.setMode('fp')`, set `__lichtung.player.x/z` next to `__lichtung.stone`, wait 200 ms):
  - approach within 2.5 m → `#greet` loses `.gone`; `state.uiOpen===true`.
  - while open: dispatch `keydown KeyW` + wait 500 ms → `player.x/z` unchanged; drag on canvas → `player.yaw` unchanged; dispatch `Escape` → pop-up closed, `state.greet` unchanged.
  - re-arm: close, walk to 4 m away, wait, return within 2.5 m → pop-up reopens; with a greeting set, `#greetInput.value` equals it and `#greetDel` is visible; standing still does not reopen after closing.
  - whitespace: set input value to `'   '`, dispatch `input` → `#greetYes.disabled===true`.
  - Ja with `'Gruß vom See'` → `state.greet==='Gruß vom See'`, pop-up closed, `STARGREET.count>0`.
  - Löschen → `state.greet===''`, `STARGREET.count` decays to 0.
  - non-eligible: `state.xr=true` → approach → no pop-up; `state.xr=false`, `setMode('orbit')` → no pop-up; back to fp → pop-up opens.
  - screenshots: `/tmp/shots/t3-stone.png` (stone + rune by the lake, check no rock/tree overlaps the spot — nudge `STONE` along the shore and re-verify if occupied), `/tmp/shots/t3-popup.png`, `/tmp/shots/t3-night.png` (hour 23, formed greeting).

- [ ] **Step 2: Run to verify it fails.** Expected: FAIL — `__lichtung.stone` undefined, no `#greet` element.

- [ ] **Step 3: Implement `web/js/state.js`.** Add `uiOpen:false` to `state`.

- [ ] **Step 4: Implement `web/js/stone.js`** (header comment style like the other modules; no `rnd()`):
  - `export const STONE={x:17.5,z:-14.0};`
  - Stone mesh: `add(new THREE.DodecahedronGeometry(.55,0),weatherize(std(0x8d877d,{flatShading:true}),'rock'),STONE.x,heightAt(STONE.x,STONE.z)+.3,STONE.z,scene)`, `m.scale.set(1,2.1,1)` (≈1.2 m tall), `settle([m],.05)` (import `settle` from `world.js`), `onGround(m,'rest','magic stone',.6)`, `CIRCLES.push([STONE.x,STONE.z,.5])`.
  - Rune: `CircleGeometry(.12,16)` on the clearing-facing side at ~0.8 m height, `MeshBasicMaterial({color:0xffd27a,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})`, `rotation.y=Math.atan2(-STONE.x,-STONE.z)` (faces the origin; fine-tune visually via `/tmp/shots/t3-stone.png`).
  - Pop-up wiring: `const box=$('greet'),inp=$('greetInput'),yes=$('greetYes'),no=$('greetNo'),del=$('greetDel'); let open=false,armed=true;` — `show()`: `open=true; state.uiOpen=true; inp.value=state.greet; del.classList.toggle('gone',!state.greet); box.classList.remove('gone'); yes.disabled=!inp.value.trim(); inp.focus();` — `hide()`: `open=false; state.uiOpen=false; box.classList.add('gone');`. Listeners: `inp` on `input` → `yes.disabled=!inp.value.trim()`; `yes` on `click` → `const t=inp.value.trim(); if(t){setGreeting(t); hide();}`; `no` → `hide`; `del` → `setGreeting(''); hide();`; window `keydown` → `if(e.code==='Escape'&&open)hide();`.
  - `export function updateStone(dt)`: rune pulse `runeMat.opacity=(.22+.18*Math.sin(state.T*2.1))*(.3+.7*skyU.uStars.value)`; `const d=Math.hypot(player.x-STONE.x,player.z-STONE.z); if(d>3.5)armed=true; const eligible=state.mode==='fp'&&!state.xr&&!state.rider; if(open&&!eligible)hide(); if(!open&&armed&&eligible&&d<2.5){show(); armed=false;}`.

- [ ] **Step 5: Add the pop-up markup to `web/index.html`** (before the loader div) and the preload `<link rel="modulepreload" href="js/stone.js">` between `js/state.js` and `js/terrain.js`:

```html
<div class="greet gone" id="greet" role="dialog" aria-labelledby="greetTitle">
  <h2 id="greetTitle">Sternbegrüßung</h2>
  <p>Möchtest du eine Sternbegrüßung in die Nacht stellen?</p>
  <input type="text" id="greetInput" maxlength="24" placeholder="Dein Text …" aria-label="Text der Sternbegrüßung">
  <div class="greetBtns">
    <button id="greetYes" class="abtn">Ja</button>
    <button id="greetNo" class="abtn">Nein</button>
    <button id="greetDel" class="abtn gone">Löschen</button>
  </div>
</div>
```

- [ ] **Step 6: Style it in `web/css/style.css`** matching the existing pattern (`--glass`, `--line`, `--ember`, radius 22px like `.card`): `.greet{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;width:min(360px,90vw);display:flex;flex-direction:column;gap:10px;padding:18px 20px;background:var(--glass);border:1px solid var(--line);border-radius:22px;...}` and `.greet.gone{opacity:0;pointer-events:none}`; `.greetBtns{display:flex;gap:8px}`; text input styled like the panel's controls. Add a `prefers-reduced-motion` no-transition rule like the existing one if transitions are used.

- [ ] **Step 7: Suspend input in `web/js/controls.js`.** In `moveAxes()` add as the first line: `if(state.uiOpen)return {f:0,r:0,run:false,up:0};`. In the `pointermove` handler's `if(state.mode==='fp'){` branch add after it: `if(state.uiOpen){p.x=e.clientX;p.y=e.clientY;return;}`.

- [ ] **Step 8: Wire up `web/js/main.js`.** After the `SG` step add `const STO=await step(.5,()=>load('./stone.js'));  // magic stone by the lake; uses no rnd()` and reduce the terrain step weight `39.5` → `39` (keeps the sum at 100). In `tick` insert `STO.updateStone(dt);` directly after `CO.updateCamera(dt);`. Add `stone:STO.STONE` to `window.__lichtung`.

- [ ] **Step 9: Run the e2e test to verify it passes.** Run: `node /tmp/greet-e2e.mjs`. Expected: all assertions pass; screenshots show the stone (no overlapping rock/tree — if one overlaps, nudge `STONE` along the shore, e.g. ±1–2 m, and re-run), the pop-up, and the formed greeting at night.

- [ ] **Step 10: Run the project checks.** Run: `node tools/world-check.mjs`, `node tools/floor-check.mjs`, `node tools/ground-check.mjs` (needs Chromium + network; if unavailable in the sandbox, report that instead of blocking). Expected: exit code 0 each; ground-check finds the `magic stone` mark with no gap/burial.

- [ ] **Step 11: Commit.**

```bash
git add web/js/stone.js web/js/state.js web/js/controls.js web/js/main.js web/index.html web/css/style.css
git commit -m "feat(stone): magic stone by the lake opens a pop-up to set, change or delete the star greeting"
```

### Task 4: Docs and full verification

**Files:**
- Modify: `AGENTS.md`
- Test: full check suite + full e2e run

- [ ] **Step 1: Update `AGENTS.md`.** Replace the existing **Star greeting** bullet with:

> - **Star greeting** (`stargreet.js`, no `rnd()`): when a greeting text is set (`state.greet`, via the magic stone), stars fly in at night and spell it toward the start view (~4–19° up) as one auto-fit line sampled from a canvas; twinkle, flash, a glitter wave sweeps through, shooting stars cross (only while a greeting is formed); at dawn they drift back out. `setGreeting(text)` rebuilds the star targets (empty = none, drift-out clear). One additive `THREE.Points`, all motion in the vertex shader from `uForm`/`uVis`/`uTime`, drawn right after the sky without depth write, so `post.js` treats it as sky. `updateStarGreet` runs right after `updateEnvironment`.
> - **Magic stone** (`stone.js`, no `rnd()`): a standing stone with a glowing rune on the lake shore toward the clearing (`STONE`); walking within 2.5 m of it in first person (not in VR, not riding) opens a German pop-up to set, change or delete the star greeting; the text persists in the savegame (`save.js`). While the pop-up is open, `state.uiOpen` suspends walk/look input (`controls.js`). `updateStone` runs right after `updateCamera`.

  Also insert `` `updateStone` `` between `` `updateCamera` `` and `` `updateXR` `` in the main-loop updater list, and add `sg`, `stone` to the `window.__lichtung` debug-handle list.

- [ ] **Step 2: Run the full check suite.** Run: `node tools/world-check.mjs`, `node tools/dwell-check.mjs`, `node tools/vrmenu-check.mjs`, `node tools/floor-check.mjs`, `node tools/floor-check.mjs --mobile`, `node tools/snow-check.mjs`, `node tools/room-check.mjs`, `node tools/refuge-check.mjs`, `node tools/ground-check.mjs`, `node tools/ground-check.mjs --mobile`. Expected: exit code 0 each (report any that cannot run in the sandbox, e.g. missing Chromium/network).

- [ ] **Step 3: Run the full e2e once more** (`node /tmp/greet-e2e.mjs`) and review all screenshots in `/tmp/shots/` (stone placement, pop-up look, formed greeting day/night, wide-text auto-fit, mobile viewport if the script supports it).

- [ ] **Step 4: Commit.**

```bash
git add AGENTS.md
git commit -m "docs: AGENTS.md — dynamic star greeting and the magic stone"
```

## Self-Review (run after writing)

1. **Spec coverage:** goals → Tasks 1–3; non-goals (VR, sound, etc.) → constrained in Task 3 (`eligible`); constraints (no `rnd()`, preload, German, onGround, 24 chars) → Global Constraints + Tasks 3/4; persistence → Task 2; e2e → every task; AGENTS.md → Task 4. No gaps.
2. **Step scan:** each step names one action with exact values/signatures; code blocks appear only for exact copy (HTML, AGENTS.md text) and algorithms the signature does not determine (auto-fit formula, trigger FSM).
3. **Type consistency:** `setGreeting(text)` (Task 1) is called in Tasks 2–3 with a string; `STARGREET.count` getter used in tests; `state.greet`/`state.uiOpen` defined in Task 1/3 and read in `controls.js`/`save.js`/`stone.js`; `STONE`/`updateStone` produced in Task 3, wired in the same task.
4. **Review Focus:** each of the 5 lines maps to e2e steps in Tasks 1–3 (fresh/old save → T1+T2; whitespace → T3; re-arm/pre-fill → T3; suspension → T3; non-eligible modes → T3).
5. **Proportion:** plan ≈ same order as the spec; bodies limited to formulas, FSM and exact copy.
