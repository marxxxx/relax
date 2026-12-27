# Horses and Sheep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Horses and sheep live in the yurt valley, can be ridden on desktop and in VR, and cost nothing beyond 250 m.

**Architecture:** `herds.js` holds the pure rules (bounds, gaits, placement, culling) and is tested in node. `livestock.js` builds the
models. `animals.js` drives them through its existing land-animal code. `gazemenu.js` gets a second animal row.

**Tech Stack:** plain ES modules, three 0.187 via `./three.js`, `node:test` + `node:assert/strict`.

**Spec:** `docs/superpowers/specs/2026-12-27-horses-and-sheep-design.md`

## Global Constraints
- No `rnd()` while modules are evaluated or herds are placed; use `hash()` (`util.js`).
- No packages, no build step. Relative imports: `from './x.js'`, single quotes.
- Match the dense code style. UI text German: "Pferd" 🐴, "Schaf" 🐑.
- Every new module gets a `modulepreload` in `web/index.html`.
- No live animal is farther than 170 m from `CAMPXZ` or closer than 330 m to the origin.

## Review Focus
1. Picking "Pferd" at the clearing, 470 m away: it must be simulated at once, not stay frozen (Task 1, `awake`).
2. A ridden horse pushed against the valley border, river or a yurt: it slides or stops and can always turn back (Task 1).
3. The open yurt's doorway: no animal walks inside (Task 1).
4. Slider at 0 while riding: back on foot, both buttons disabled; just above 0: at least one of each (Task 1 count, Task 4 browser).
5. Phone terrain grid: hooves on the visible ground (Task 2, `meshHeight`; Task 4 browser).

---

### Task 1: Herd rules (`herds.js`) and the test runner

**Files:** Create `web/js/herds.js`, `tests/setup.mjs`, `tests/herds.test.mjs`

**Interfaces — Produces:**
- `tests/setup.mjs`: browser globals and the `three` stub hook, as in `tools/world-check.mjs`; exports `load(file)` importing from `web/js/`.
- `SEE=250`, `CAMP_R=170`, `VALLEY_R0=330`
- `HERDS={horse:{home:[470,-36],r:18,gap:4,n:10,nMobile:6},sheep:{home:[432,54],r:14,gap:2.5,n:20,nMobile:12}}`
- `GAIT[kind]={walk,run,wander,flee,shy}`: fox 1.6/5/1.15/4.4/6, deer 1.9/5/1.15/4.4/8 (today's values), horse 2.2/9/1/6.5/7, sheep 1.3/3.2/.7/3/6
- `inValley(x,z):boolean`
- `valleyCircles(circles):circle[]` — those within `CAMP_R+10` of the camp
- `stockOK(x,z,circles,rooms):boolean` — in the valley; circles grown by .8; not in a room grown by 1; not in deep water (rule of
  `blocked`, `collision.js`); terrain gradient ≤ .6 (central difference, ±1 m)
- `placeHerd(h,n,ok):[x,z][]` — deterministic, by `hash`
- `shownOf(f,n):number` — 0 at `f<=0`, else `max(1,round(f*n))`
- `awake(a,rider,cx,cz):boolean` — `a===rider` or within `SEE` of the camera

- [ ] **Step 1: Write the failing tests**
  - `awake`: true at 249 m, false at 251 m, true at 470 m when `a===rider`, false from the clearing (0,8) for both homes, true from the pass (302,4)
  - `shownOf`: (0,10)=0, (.01,10)=1, (.5,10)=5, (.5,20)=10, (1,20)=20
  - `GAIT`: `horse.run>deer.run`, `sheep.run<deer.run`; fox and deer equal the values above
  - `inValley`: both homes true; (0,8), (302,4) and camp+(171,0) false
  - `stockOK`: homes true; main river midstream away from the ford (`RIVERS[0].pts`, depth > .8, in the valley) false; ford (524,7) true;
    a circle `[470,-36,3.3]` makes its centre and 4 m away false, 4.2 m true; a room `{x:470,z:-36,r:3}` false at 3.9 m
  - `placeHerd`: full `n` for both herds, every spot `stockOK`, pairwise ≥ `gap`, within `r` of home, two calls deep-equal,
    and `rnd()` afterwards returns the value it returns without the call (compare with 7·16807 mod 2³¹−1)
  - border: from every placed spot, walking outward in 8 directions in 1 m steps stops within `CAMP_R`, and the last accepted spot has an accepted neighbour (it can turn back)
- [ ] **Step 2:** `node --test` → FAIL, cannot find `herds.js`
- [ ] **Step 3:** Implement `web/js/herds.js` (imports only `util.js` and `world.js`; the room test takes the `inRoom` rule inline, since `collision.js` pulls in state)
- [ ] **Step 4:** `node --test` → all pass; `node tools/world-check.mjs` → ALL OK
- [ ] **Step 5:** Commit `feat(animals): herd rules for the valley, node:test runner`

### Task 2: Models and behaviour

**Files:** Create `web/js/livestock.js`; modify `web/js/animals.js`, `web/index.html`; test `tests/modules.test.mjs`

**Interfaces**
- Consumes: Task 1.
- Produces: `makeHorse(coat)` (`coat` 0..3: bay, chestnut, grey, black) and `makeSheep(dark)` → `{g,neck,head,legs[4],tailG,kind,anchor:neck,eyeOff,graze:[neckPitch,headPitch]}`,
  facing +z, hooves at y=0. Withers about 1.5 m (horse) and .7 m (sheep). One mesh per moving part (body, neck, head, tail, 4 legs = 8),
  geometry merged with vertex colours, one shared material `weatherize(…,'animal')`.
- `animals.stock` next to `animals.land`; every stock animal carries `ok(x,z)` and `home`.

- [ ] **Step 1: Failing tests:** `index.html` preloads every file in `web/js/` except `main.js` (if the list has other gaps today, assert only `herds.js` and `livestock.js`);
  `livestock.js` and `herds.js` contain no `rnd(`
- [ ] **Step 2:** `node --test` → FAIL
- [ ] **Step 3:** Build the models in `livestock.js`; add the preloads
- [ ] **Step 4:** Wire `animals.js`:
  - `step`, `rideLand`, `pickSpot`, the flee target: use `a.ok||landOK`; speeds and shy distance from `GAIT[a.kind]`
  - `placeStock()` on the first `updateAnimals` (all colliders exist by then), using `valleyCircles(CIRCLES)` and `ROOMS`
  - stock: `shown` from `shownOf`; `live=shown&&awake(…)` with the camera's world position; `g.visible=live&&!rid(a)`; only live ones are updated
  - height: `meshHeight` for stock, `heightAt` as today for the others; neck and head pitch from `a.graze` (deer `[2.1,-1]`)
  - `KINDS`: horse and sheep after deer; `animalCount` includes both herds
- [ ] **Step 5:** `node --test` → pass; load the app: no console errors, both buttons work
- [ ] **Step 6:** Commit `feat(animals): horses and sheep in the yurt valley`

### Task 3: VR menu, second animal row

**Files:** Modify `web/js/gazemenu.js`, `tools/vrmenu-check.mjs`; test `tests/vrmenu.test.mjs`

**Interfaces — Produces:** `CH=758`; animal rows at y 346 (`fox deer horse sheep`, width 228, x 32) and y 464 (`bird gull dolphin`, width 228, x 154); bottom row at y 604.

- [ ] **Step 1: Failing tests:** animal ids in that order; horse is "Pferd" 🐴 and sheep "Schaf" 🐑; no overlaps, all inside `CW`×`CH`; `hitItem` at each centre returns that item; every animal id is a key of `GAIT` or one of bird, gull, dolphin
- [ ] **Step 2:** `node --test` → FAIL
- [ ] **Step 3:** Change the layout; in `vrmenu-check.mjs` update the id list and replace 640 with `CH`
- [ ] **Step 4:** `node --test` and `node tools/vrmenu-check.mjs` → pass
- [ ] **Step 5:** Commit `feat(vr): horses and sheep in the menu`

### Task 4: Browser verification and docs

**Files:** Modify `AGENTS.md` (test command, `herds.js`/`livestock.js`, distance rule)

- [ ] **Step 1:** Serve `web/`; in the browser, desktop and phone viewport, capture screenshots outside the repo:
  - clearing: every stock animal has `g.visible===false` and its position is unchanged after 3 s
  - "Pferd", then "Schaf": the camera is in the valley, W moves, Shift is faster, a second click takes the next animal
  - ride into the border and the river: stays `stockOK`
  - slider to 0 while riding: `state.rider===null`, both buttons disabled
  - `vrSim(true)`: menu shows seven animals, picking "Pferd" rides it, tap cycles the stance, Absteigen lands on walkable ground
  - yurt positions equal those on `main` (layout unchanged); draw calls at the clearing equal `main`'s within the other animals' variation
- [ ] **Step 2:** `node --test` and every `tools/*-check.mjs` → pass (`ground-check` needs a local Chromium: report it if it cannot run)
- [ ] **Step 3:** Update `AGENTS.md`; commit `docs: horses, sheep and the test runner`
