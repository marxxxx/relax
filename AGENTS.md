# AGENTS.md

This file provides guidance to Coding Agents when working with code in this repository.

## Project

"Lichtung" — a browser-only Three.js scene of a forest cabin on a clearing (lake, campfire, cliff coast with beach and sea) with a day/night cycle, weather presets, orbit and first-person walk modes, post-processing and procedural audio. UI text is German.

## Development

There is no build step, package manager, linter or test suite. Everything that ships lives in `web/` and runs as plain ES modules in the browser.

- Run locally: serve `web/` over HTTP (ES modules don't load from `file://`), e.g. `python3 -m http.server -d web 8000`, then open http://localhost:8000.
- Three.js **r128** is loaded as a global `THREE` from cdnjs in `web/index.html` — modules use `THREE.*` without importing it. Stick to the r128 API (e.g. `outputEncoding`/`sRGBEncoding`, not `outputColorSpace`).
- Debug handle: `window.__lichtung` exposes `{player, setMode, animals, state, camera, vrTap, save, res}` in the console (`vrTap()` = the VR select/tap, `save.writeSave()` = save now, `res` = adaptive resolution: `res.auto=false; res.set(res.max)` pins full resolution).
- Headless browser in the agent container: relax renders with WebGL (not WebGPU). Check the renderer before judging speed: `gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)` on a page from `localhost`. `SwiftShader` means CPU rendering: fps, frame times and `res` say nothing about real performance then; report "not measurable here" instead of a performance problem. The container gets the host GPU on Linux hosts (`.adw/README.md` section 7).

## Deployment

`.github/workflows/deploy.yml` publishes only `web/` to GitHub Pages on every push to `main`. It cache-busts by appending `?v=<short sha>` to local `.css`/`.js` references in HTML and to relative imports in JS via `sed`. Keep imports in the form `from './x.js'` / `import './x.js'` (single quotes, relative path, `.js` extension) so the regex matches them. The regex does not touch dynamic `import()`: `main.js` loads modules via `load('./x.js')`, which appends its own `?v=` query (from `import.meta.url`) — a module imported once with and once without `?v` is evaluated twice. Staging builds of every branch use `main`'s `build-site.sh`. `index.html` lists every module as `<link rel="modulepreload">` so they fetch in parallel — add new modules there too.

## Architecture

- **Side-effect modules build the scene at import time.** `web/js/main.js` imports the scene modules (`sky`, `lights`, `terrain`, `cabin`, `interior`, `campfire`, `trees`, `props`, `grass`, …) one by one via `await step(weight, ()=>import(...))` (in the same order static imports would evaluate them), so the loader's progress bar can repaint in between; they add their meshes to `scene` when evaluated. Weights are each step's measured share of load time and sum to 100 together with the shader-compile and warm-up-frame steps. Placement uses the seeded `rnd()` from `util.js`, a single shared sequence — **changing the import order, or adding/removing `rnd()` calls in an earlier module, reshuffles the world layout.**
- **Main loop** (`main.js`, `tick(dt)`): advances `state.hour`, then calls per-frame updaters in a fixed order: `updateWeather` → `updateEnvironment` (returns `env`: sun direction/colour, sky colours, `sy`) → `updateSea/Effects/Precipitation(env)` → `updateCamera` → `updateXR` → `updateAudio` → `updateUI` → `renderFrame`. The loop runs via `renderer.setAnimationLoop` (window rAF stops during a VR session).
- **Shared mutable state** lives in `state.js` (`state`, weather presets `W`, and `cur` — the current weather, blended toward the selected preset each frame by `weather.js`). Since imported bindings are read-only, anything written by multiple modules goes on these objects.
- **World geometry** (`world.js`): `heightAt(x,z)` is the single source of truth for terrain height, plus landmarks (`LAKE`, `FIRE`, `SEA`, `coastEdge`, trail/`GULLY` path, `pathDist`). Terrain mesh, tree/prop/grass placement, collision and audio all derive from it.
- **Collision** (`collision.js`): modules push obstacles into `BOXES`/`CIRCLES` while building; `controls.js` uses `blocked`, `tooSteep`, `floorAt`, `isInside` for walk mode.
- **Weather in shaders** (`materials.js`): `WU` holds global uniforms (time, wind, snow, wetness, sun). `weatherize(mat, key)` patches built-in materials via `onBeforeCompile` to add snow cover, wetness, wind sway; `key` (`'terrain'`, `'grass'`, …) selects extra shader code and the program cache key.
- **Rendering paths** (`renderer.js`, `post.js`): on WebGL2 (`POST` true) the scene renders to a float target and `post.js` does height fog, sun shafts, bloom, ACES tone mapping and colour grade (always on); on WebGL1 it falls back to built-in tone mapping and `FogExp2`. `environment.js` drives both paths' fog/grade uniforms via `PP`.
- **VR** (`xr.js`, WebXR `immersive-vr`, aimed at phone-in-headset/Cardboard: 3DoF, one button): while presenting, `state.xr` is true, the camera sits in `rig` (`renderer.js`) which follows `player` at eye height, and the headset sets the camera's local pose — so read the camera's *world* position (`getWorldPosition`), not `camera.position`. No post pass in VR: `useBuiltIn(true)` (`post.js`) switches to the WebGL1 look (ACES tone mapping + `fogX`). Custom `ShaderMaterial`s with `fog:true` need `THREE.UniformsLib.fog` in their uniforms. Input: gaze at the ground + tap = teleport, otherwise tap = next viewpoint (`VIEWS`).
- **Save/resume** (`save.js`, loaded last, no `rnd()`): writes `{player, weather, time, savedAt}` to `localStorage['savegame']` every second (`updateSave` in `tick`) and on `pagehide`/`beforeunload`/tab hidden; restores it at import (view via `viewState`/`setView` in `controls.js`: walking spot or orbit target, x/z = ground plane; weather = the selected preset key of `W`, set without blending; in-game hour plus a real timestamp). "Neu beginnen" clears it and reloads.
- **Mobile**: `isMobile` (`util.js`) reduces pixel ratio, shadows and instance counts throughout; keep that in mind when adding geometry or lights.
- **Performance**: An r128 `InstancedMesh` is never frustum-culled (its constructor sets `frustumCulled=false`, its bounds would be the geometry's sphere at the origin), so spread-out instances were drawn whole into the camera and every shadow pass. Add big instanced sets via `scene.add(...chunkInstances(mesh, cellSize))` (`util.js`): per-cell meshes sharing the vertex buffers, with real bounds (no `frustumCulled=false`). The point-light shadow cubes (campfire, hearth; 6 passes each) re-render only every 4th frame (`environment.js`, `shadow.autoUpdate=false` + `needsUpdate`). `post.js` `adaptRes` lowers the pixel ratio while frames are slow (not in VR). On WebGL2 the canvas has no MSAA (FXAA in the post pass does the AA).

## Code style

Dense, compact JS (multiple statements per line, short names, minimal comments with a `// ---------- section ----------` header style). Match it when editing.
