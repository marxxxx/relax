# three.js r128 → 0.187 Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Lichtung from three.js r128 (global script) to three.js 0.187.0 (ES module) with `WebGLRenderer`, keeping the look, the world layout and VR behaviour unchanged.

**Architecture:** An import map in `index.html` maps `three` to cdnjs. Every module imports `THREE` through a one-line wrapper `web/js/three.js`, which turns ColorManagement off before any scene code runs, so hex colours stay linear as in r128. The breaking changes are handled at the few places they touch: API renames, the r128 point-light falloff and π light scale, instanced culling bounds, the VR MSAA hook and the WebGL1 removal.

**Tech Stack:** three.js 0.187.0 (`three.module.min.js` + `three.core.min.js` from cdnjs), plain ES modules, no build step. Verification uses the Playwright MCP in Chromium, `tools/world-check.mjs` (Node 24) and a new screenshot diff `tools/shot-diff.py` (Python 3, PIL + numpy are installed).

**Spec:** No spec document. The scope was agreed in chat on 2026-11-29: update three now and keep `WebGLRenderer`. WebGPU/TSL is out of scope. The look must stay the same.

**Branch:** `20_three_update`, created from the current feature branch `19_vr_comfort_performance` (its HEAD, not `main`). It builds on that branch's `renderer.js`/`xr.js` built-in look and VR code. No rebase onto `main`.

## Global Constraints

- three **0.187.0** exactly, from `https://cdnjs.cloudflare.com/ajax/libs/three.js/0.187.0/`. No addons, no `three/webgpu`, no TSL.
- `three.module.min.js` imports `./three.core.js` (unminified, 1.5 MB). The import map must remap that URL to `three.core.min.js`.
- The `<script type="importmap">` must come before the first `<link rel="modulepreload">` and before any module script.
- Modules import three as `import * as THREE from './three.js';` (single quotes, relative, `.js`, so the deploy regex stamps `?v=`). Never import `'three'` directly outside `web/js/three.js`.
- `THREE.ColorManagement.enabled=false` (in `web/js/three.js`). Colour values keep r128 semantics (hex = linear). Do not convert colours.
- Light levels and falloff stay as r128 non-physical: intensities are multiplied by `LI=Math.PI` and `getDistanceAttenuation` is patched to the r128 legacy formula.
- WebGL2 is required: 0.187 throws on WebGL1. Without WebGL2, show the existing German error text from `renderer.js`.
- Do not change the import order, `rnd()` calls or `main.js` step weights. `node tools/world-check.mjs` must stay all OK.
- Dense code style, `// ---------- section ----------` headers, German UI text, English comments.
- Look parity: `python3 tools/shot-diff.py` against the r128 baseline passes for every view (thresholds in Task 1). The only accepted visual differences are the PCF shadow edge pattern (dithered Vogel disk instead of r128's PCFSoft) and draw counts that are equal or lower.

## Verification harness (used by every task)

- Serve with `python3 -m http.server -d web 8000` (background). `SHOTS=<scratchpad>/three-shots` (any persistent temp dir, never committed).
- **Views:** each view is a savegame JSON (`{player:{mode,x,z,…},weather:{preset},time:{hour,real},savedAt}`, format from `save.js`). In Task 1 Step 1 the implementer picks concrete coordinates once and writes them to `$SHOTS/views.json`. Later shots reuse that file unchanged. Required views:
  - `A` orbit overview, 12:00, `klar`
  - `B` orbit facing the sea/sun, 17.5, `klar` (golden light, sun shafts)
  - `C` orbit close to the campfire, 23:00, `klar` (fire point light and its shadow)
  - `D` `fp` in the cabin by the hearth, 21:00 (hearth, lantern, bounce light)
  - `E` `fp` on the beach/cliff looking at the sea, 9:00, `wolken`
  - `F` orbit, 12:00, `schnee` (snow on terrain, trees, grass, rocks, roofs)
  - `G` orbit, 8:00, `nebel`
  - `H` orbit over the valley (posts, river, yurt, camp light), 22:00
- **Shot procedure (Playwright MCP):**
  1. Navigate to `http://localhost:8000/`.
  2. `localStorage.setItem('savegame',JSON.stringify(view))`, then navigate again.
  3. Wait for `#loader.gone`.
  4. `__lichtung.state.playing=false`, then wait 2 s.
  5. Screenshot to `$SHOTS/<phase>/<view>.png` at viewport 1280×800.
  6. Read the draw counts with `const {renderer:r}=await import('/js/renderer.js');r.info.autoReset=false;` then, 4 times: `r.info.reset()`, wait one rAF, record `{calls,triangles}`. Keep the max of each, append to `$SHOTS/<phase>/info.json`, then set `r.info.autoReset=true`.
- **Built-in path shots (VR look, desktop):** after loading a view, run `const P=await import('/js/post.js');P.useBuiltIn(true);__lichtung.state.xr=true`, wait 1 s and save `$SHOTS/<phase>/bi-<view>.png` for views B, C, D, E, H. Then `P.useBuiltIn(false);__lichtung.state.xr=false`.
- **Console:** after every load, `browser_console_messages` must contain no errors. A three deprecation warning counts as a failure from Task 3 on.

---

### Task 1: three 0.187 as ES module, API renames, WebGL2 only

**Files:**
- Create: `web/js/three.js`, `tools/shot-diff.py`
- Modify: `web/index.html` (head preloads, remove the r128 `<script>` near the end), every `web/js/*.js` that contains `THREE.` (find with `grep -l 'THREE\.' web/js/*.js`), and specifically:
  - `web/js/renderer.js`: context/renderer creation, `outputEncoding`, `POST`, fog chunk patches
  - `web/js/post.js`: `POST` branches, `useBuiltIn`
  - `web/js/environment.js`: lines 3, 75, 96
  - `web/js/materials.js`: `WATER_TAIL`
  - `web/js/sky.js`, `web/js/sea.js`: `encodings_fragment`
  - `web/js/textures.js:2`, `web/js/xr.js:50`: texture encoding
- Modify: `tools/world-check.mjs`, `AGENTS.md`

**Interfaces:**
- Produces: `web/js/three.js`, which re-exports the full three namespace (`export * from 'three'`) after `THREE.ColorManagement.enabled=false`.
- Produces: `renderer.js` no longer exports `POST`. The post pass is always on outside VR.
- Produces: `python3 tools/shot-diff.py BASE NEW` compares every PNG in `NEW` with the same name in `BASE` (a `NEW` file missing from `BASE` is a failure). It prints one line per file (global mean-luma Δ, worst 8×8-grid-cell Δ, both on 0–255) and exits 1 if any file has global |Δ| > 4 or cell |Δ| > 12.

- [ ] **Step 1: Capture the r128 baseline (before any edit).** Write `tools/shot-diff.py` (PIL + numpy, grayscale luma `0.299R+0.587G+0.114B`, grid 8×8; missing counterpart = failure). Pick the views and write `$SHOTS/views.json`. Shoot all views and the built-in shots into `$SHOTS/base/`. Run `python3 tools/shot-diff.py $SHOTS/base $SHOTS/base`. Expected: all Δ 0, exit 0. Then shoot `base` a second time into `$SHOTS/base2/` and diff it against `base`. Expected: exit 0. This shows the thresholds tolerate grain, fire flicker and animals. If it fails, set each threshold to the observed maximum + 2 and note the new values in the script header.
- [ ] **Step 2: Run `node tools/world-check.mjs`.** Expected: only `OK` lines, exit 0.
- [ ] **Step 3: Add the import map and preloads to `web/index.html`.** Insert this in `<head>` directly before the first `modulepreload` line:
  ```html
  <script type="importmap">{"imports":{"three":"https://cdnjs.cloudflare.com/ajax/libs/three.js/0.187.0/three.module.min.js","https://cdnjs.cloudflare.com/ajax/libs/three.js/0.187.0/three.core.js":"https://cdnjs.cloudflare.com/ajax/libs/three.js/0.187.0/three.core.min.js"}}</script>
  ```
  Add `<link rel="modulepreload">` for both CDN URLs (`three.module.min.js`, `three.core.min.js`) and for `js/three.js`. Delete the `<script src=".../r128/three.min.js">` line.
- [ ] **Step 4: Create `web/js/three.js` with exactly this content:**
  ```js
  // three.js 0.187 (import map 'three' → cdnjs). Every module imports THREE from here, so this runs before any scene code.
  import * as THREE from 'three';
  THREE.ColorManagement.enabled=false;   // r128 look: hex/Color values are linear, no sRGB→linear conversion
  export * from 'three';
  ```
- [ ] **Step 5: Import the wrapper everywhere.** Add `import * as THREE from './three.js';` as the first import line of every module from the grep in **Files**. Do not touch `main.js` unless it contains `THREE.`.
- [ ] **Step 6: API renames.**
  - `renderer.js:13`: replace with `renderer.outputColorSpace=THREE.SRGBColorSpace;`.
  - `textures.js:2` and `xr.js:50`: `.encoding=THREE.sRGBEncoding` becomes `.colorSpace=THREE.SRGBColorSpace`.
  - `#include <encodings_fragment>` becomes `#include <colorspace_fragment>` in `sky.js`, `sea.js` and `materials.js` (`WATER_TAIL`).
  - The fog varying `fogDepth` becomes `vFogDepth` in all four `renderer.js` fog chunk patches and in `materials.js` `WATER_TAIL`, matching 0.187's own chunks.
- [ ] **Step 7: WebGL2 only.**
  - `renderer.js`: if `gl2` is null, set the existing `$('loader').innerHTML=…` message and `throw new Error('WebGL2 missing')`. Otherwise `renderer=new THREE.WebGLRenderer({canvas,context:gl2})`, still inside the try/catch with the same message.
  - Delete `export const POST`. Set `renderer.toneMapping=THREE.NoToneMapping` and `scene.fog=null`.
  - Reword the comments "WebGL1, VR" / "WebGL1 falls back…" to "VR".
  - `post.js`: make the `if(POST){…}` block unconditional, remove `if(!POST)return;` in `useBuiltIn`, write `if(state.xr)` in `renderFrame`, and drop the `if(POST)` guards before `PP.resize()`. Delete the `scene.traverse(…needsUpdate…)` line and its r128 comment: 0.187 recompiles when tone mapping or fog changes.
  - `environment.js`: `!POST||state.xr` becomes `state.xr` (2 places), and drop `POST` from the import.
- [ ] **Step 8: Keep `tools/world-check.mjs` working.** Replace the `globalThis.THREE=…` line with a `registerHooks` (from `node:module`) resolve hook. The hook maps the specifier `'three'` to `'data:text/javascript,'+encodeURIComponent(STUB)` with `shortCircuit:true`. `STUB` exports `class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}` and `const ColorManagement={enabled:true}`. Register it before the dynamic `import()` of `world.js`.
- [ ] **Step 9: Check that the shader patch targets exist.** Load the page and evaluate:
  ```js
  const T=await import('/js/three.js'),L=T.ShaderLib,C=T.ShaderChunk;
  ({vs:['#include <beginnormal_vertex>','#include <begin_vertex>','#include <worldpos_vertex>'].every(s=>L.standard.vertexShader.includes(s)),
   fs:['#include <color_fragment>','#include <tonemapping_fragment>'].every(s=>L.standard.fragmentShader.includes(s)),
   dist:L.distance.vertexShader.includes('#include <project_vertex>'),
   tm:C.tonemapping_pars_fragment.includes('uniform vec4 bGradeA'),
   fog:C.fog_fragment.includes('hFog(')})
  ```
  Expected: all `true`. A failed `.replace` in `weatherize`, `trees.js` or `renderer.js` is silent otherwise.
- [ ] **Step 10: Verify.**
  - `node tools/world-check.mjs`: all OK.
  - The page loads with no console errors. The only allowed warning is `PCFSoftShadowMap has been removed`, which Task 3 fixes.
  - The Network panel shows `three.core.min.js` and no `three.core.js`.
  - Shoot `$SHOTS/t1/`. Expected: same world layout as `base`. Lighting differs (fixed in Task 3), and instanced sets may miss chunks (fixed in Task 2). Do not run `shot-diff` yet.
- [ ] **Step 11: Update `AGENTS.md`.**
  - Development: three **0.187.0** via import map from cdnjs. Modules use `import * as THREE from './three.js'`. The wrapper turns ColorManagement off (hex = linear, r128 look). Use the current three API.
  - Deployment: CDN URLs in the import map and preloads are versioned and not stamped. `js/three.js` is in the modulepreload list. The import map comes first.
  - Rendering paths: remove WebGL1. The built-in path is VR only.
- [ ] **Step 12: Commit.**
  ```bash
  git add web/index.html web/js tools/world-check.mjs tools/shot-diff.py AGENTS.md
  git commit -m "chore: three.js 0.187 as ES module via import map; WebGL2 only"
  ```

### Task 2: Instanced chunk bounds for 0.187 culling

**Files:**
- Modify: `web/js/util.js:20-33` (`chunkInstances`)
- Modify: `AGENTS.md` (Performance paragraph)

**Interfaces:**
- Consumes: Task 1 `THREE` import.
- Produces: `chunkInstances(src,cell,pad=1)` keeps its signature and return value (an array of `InstancedMesh`). Each mesh shares `src.geometry` and carries its own world-space `mesh.boundingSphere`.

Why: in 0.187, `InstancedMesh` culls with its own `boundingSphere`. Lazily, that sphere is the union of `geometry.boundingSphere` moved by every instance matrix. The current code writes a world-space cell sphere into a per-cell `geometry.boundingSphere`, which then gets offset a second time, so chunks get culled in the wrong place.

- [ ] **Step 1: Write the bounds check and run it on the Task 1 state.** Evaluate on view A:
  ```js
  const {scene}=await import('/js/renderer.js');const T=await import('/js/three.js');const M=new T.Matrix4(),P=new T.Vector3();let bad=0,n=0;
  scene.traverse(o=>{if(!o.isInstancedMesh)return;n++;if(!o.boundingSphere)o.computeBoundingSphere();
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);P.setFromMatrixPosition(M);if(P.distanceTo(o.boundingSphere.center)>o.boundingSphere.radius)bad++;}});
  ({n,bad})
  ```
  Expected now: `bad>0` (red).
- [ ] **Step 2: Fix `chunkInstances`.** Build each cell's `new THREE.InstancedMesh(g,src.material,ids.length)` on the shared source geometry and drop the per-cell `BufferGeometry` copy. Set `m.boundingSphere=box.getBoundingSphere(new THREE.Sphere());m.boundingSphere.radius+=gr*s+pad;` and delete the `geo.boundingSphere` line and the `m.frustumCulled=true` line with its comment (culling is on by default in 0.187).
- [ ] **Step 3: Rerun the Step 1 check.** Expected: `bad===0`, `n>0`.
- [ ] **Step 4: Verify.** Shoot `$SHOTS/t2/` for views A, B, F and H. Expected: every tree, grass and rock area of `base` is present (compare by eye; lighting still differs). In `info.json`, `calls` is ≤ base calls × 1.05.
- [ ] **Step 5: Update `AGENTS.md`.** Replace the Performance sentence about r128 `InstancedMesh` with: three culls an `InstancedMesh` by its own `boundingSphere` (the union over all instances). For a world-wide set that is one huge sphere, so `chunkInstances` splits big sets into cells and sets each cell mesh's `boundingSphere`.
- [ ] **Step 6: Commit.**
  ```bash
  git add web/js/util.js AGENTS.md
  git commit -m "fix: per-cell instanced bounds for three 0.187 culling"
  ```

### Task 3: Light and shadow parity with r128

**Files:**
- Modify: `web/js/renderer.js` (chunk patch block)
- Modify: `web/js/lights.js` (export `LI`; `renderer.shadowMap.type` is set in `renderer.js`)
- Modify: `web/js/environment.js:60-107` (intensity writes)
- Modify: `web/js/valley.js:310`
- Modify: `web/js/campfire.js:19`, `web/js/interior.js:53` (shadow radius, if tuned)
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: Task 1 (`ShaderChunk` patch block in `renderer.js`).
- Produces: `export const LI=Math.PI` in `lights.js`, the r128 legacy light scale. Every per-frame `light.intensity=` write multiplies by it.

- [ ] **Step 1: Patch the point-light falloff.** In the `renderer.js` chunk block, replace the `getDistanceAttenuation` function in `SC.lights_pars_begin` with a regex `/float getDistanceAttenuation\([\s\S]*?\n\}/` and this exact r128 legacy body:
  ```glsl
  float getDistanceAttenuation(const in float lightDistance,const in float cutoffDistance,const in float decayExponent){   // r128 non-physical falloff
    if(cutoffDistance>0.0&&decayExponent>0.0)return pow(saturate(-lightDistance/cutoffDistance+1.0),decayExponent);
    return 1.0;}
  ```
  Afterwards, `console.error('lights_pars_begin patch failed')` if the chunk does not contain `r128 non-physical falloff`.
- [ ] **Step 2: Restore the π light scale.** Add `export const LI=Math.PI;   // three ≥r155 dropped the legacy π light factor; keeps r128 light levels` to `lights.js`. Multiply by `LI`:
  - the whole right-hand side of `environment.js` lines 60, 61 (sun/moon), 64 (hemi), 94 (win), 100 (fire), 103 (hearth), 104 (lantern) and 105 (candle);
  - in line 107 only the `sunIn*.45` term (`hearthLight.intensity` is already scaled);
  - `valley.js:310` (campLight).
  Leave the constructor intensities as they are: `tick(0)` overwrites them before the first frame.
- [ ] **Step 3: Switch the shadow type.** In `renderer.js`, set `renderer.shadowMap.type=THREE.PCFShadowMap` (0.187 removed `PCFSoftShadowMap`). Shoot views A and C with `sun.shadow.radius`, `fireLight.shadow.radius` and `hearthLight.shadow.radius` at 1, 2 and 3 (set them from the console; import the modules with `await import`). Pick the value per light whose edge softness is closest to `base`, and write it next to each light's existing `shadow.bias` line (`lights.js:11`, `campfire.js:19`, `interior.js:53`).
- [ ] **Step 4: Verify parity.** Shoot all views and the built-in shots into `$SHOTS/t3/`, then run `python3 tools/shot-diff.py $SHOTS/base $SHOTS/t3`. Expected: exit 0 and no console warnings. If C, D or H fail, check that the light in question is in the Step 2 list and that `patch failed` is not logged.
- [ ] **Step 5: Update `AGENTS.md`** with a sentence under Architecture/Rendering paths: lights use r128 non-physical levels (`LI` π scale in every intensity write, legacy falloff patched into `lights_pars_begin`). New light code must multiply intensities by `LI`.
- [ ] **Step 6: Commit.**
  ```bash
  git add web/js AGENTS.md
  git commit -m "fix: r128 light levels and falloff, PCF shadows on three 0.187"
  ```

### Task 4: VR path on 0.187 (MSAA layer, built-in look)

**Files:**
- Modify: `web/js/renderer.js` (renderer creation)
- Modify: `web/js/xr.js:156-157` (remove the old wrap)
- Modify: `AGENTS.md` (VR paragraph)

**Interfaces:**
- Consumes: Task 1 renderer creation.
- Produces: no new exports.

Why: 0.187's `WebXRManager` reads `gl.getContextAttributes()` once, in its constructor, which runs inside `new WebGLRenderer`. It no longer reads them in `setSession`, so the wrap in `xr.js` no longer reaches the XR layer (`antialias` / `samples: 4`).

- [ ] **Step 1: Write the check.** Load view A and evaluate:
  ```js
  const {renderer}=await import('/js/renderer.js');const gl=renderer.getContext();
  ({ownWrap:Object.prototype.hasOwnProperty.call(gl,'getContextAttributes'),aa:gl.getContextAttributes().antialias})
  ```
  Expected after the fix: `{ownWrap:false,aa:false}`. The real canvas has no MSAA, so the post pass stays FXAA-only.
- [ ] **Step 2: Move the wrap into `renderer.js`.** Around `new THREE.WebGLRenderer({canvas,context:gl2})`, temporarily set `gl2.getContextAttributes=()=>Object.assign(ga.call(gl2),{antialias:true})` (with `ga=gl2.getContextAttributes`), and `delete gl2.getContextAttributes` in a `finally`. Add a comment: three's XR manager reads the attributes once at creation, and `antialias:true` makes it request an MSAA XR layer (`samples:4`); nothing else in three reads `antialias`. Delete the wrap and its `.finally` in `xr.js:156-157` and keep `renderer.xr.setSession(s)`.
- [ ] **Step 3: Rerun the check.** Expected: `{ownWrap:false,aa:false}`.
- [ ] **Step 4: Verify the built-in path.** Shoot the built-in views into `$SHOTS/t4/`. In the same page, after the last built-in shot (view B), evaluate `P.useBuiltIn(false);__lichtung.state.xr=false`, wait 1 s and save `$SHOTS/t4/B.png`. Run `python3 tools/shot-diff.py $SHOTS/base $SHOTS/t4`. Expected: exit 0, no console errors. This covers the custom fog shaders (lake, river, sea, sky) with `vFogDepth` and `colorspace_fragment`, and shows the switch back to the post path recompiles correctly.
- [ ] **Step 5: Manual device check (user, phone with Cardboard).** Deploy the branch to staging. Enter VR and confirm: edges look anti-aliased, fog and grade look as before, gaze teleport and viewpoint taps work, `__lichtung.vrStats=true` shows fps and a level. Record the result in the PR description.
- [ ] **Step 6: Update `AGENTS.md`** in the VR paragraph: the MSAA request happens at renderer creation (`renderer.js`, attribute wrap), because three reads it only there.
- [ ] **Step 7: Commit.**
  ```bash
  git add web/js/renderer.js web/js/xr.js AGENTS.md
  git commit -m "fix(vr): request the MSAA XR layer at renderer creation (three 0.187)"
  ```

### Task 5: Final regression sweep

**Files:** none (fixes found here go back to the task that owns the code).

- [ ] **Step 1: Run the full sweep.** Shoot all views and built-in shots into `$SHOTS/final/` and run `python3 tools/shot-diff.py $SHOTS/base $SHOTS/final`. Expected: exit 0. Also run `node tools/world-check.mjs` (all OK) and confirm the console is clean (no errors, no warnings) on views A–H.
- [ ] **Step 2: Mobile emulation.** Use a Playwright viewport of 390×844 with DPR 3 and touch, plus a phone user agent (`isMobile` path). Load views A and D. Expected: no console errors, and the scene renders with reduced shadows/instances as before.
- [ ] **Step 3: Load and memory sanity.** On view A, `(await import('/js/renderer.js')).renderer.info.programs.length` is ≤ base + 3, and the loader still reaches 100 %. Compare the CDN transfer size: about 193 KB gzip for three vs 150 KB for r128, which is accepted.
- [ ] **Step 4: Save/resume across versions.** Write an r128-era savegame JSON (copy one from `views.json`) to `localStorage` and reload. Expected: the view, weather and hour are restored (the format is unchanged).

---

## Review Focus

- **Culled chunks:** instanced chunks (trees, grass, rocks, valley posts) must not disappear at screen edges or drop out of the sun shadow while orbiting. Task 2 Step 1/3 asserts the bounds, Step 4 compares the shots.
- **Night and interior brightness:** point-light falloff and π scale must match r128 at the campfire, hearth, lantern, window and camp light. Task 3 Step 4 covers views C, D and H via `shot-diff`.
- **Silent snow loss:** the `weatherize` `.replace` targets must still exist in 0.187. A missing one silently removes snow/wetness/wind without an error. Task 1 Step 9 asserts the targets, and view F in Task 3 Step 4 shows snow parity.
- **Built-in path shaders:** the custom fog shaders (lake, river, sea, sky) compile only when `scene.fog` is set, i.e. in VR. Errors from `vFogDepth`/`colorspace_fragment` show only there. Task 4 Step 4 covers them.
- **VR MSAA layer:** must still be requested although three reads the context attributes only at creation. Task 4 Step 1–3 checks that the wrap is gone afterwards; Step 5 is the device check.
