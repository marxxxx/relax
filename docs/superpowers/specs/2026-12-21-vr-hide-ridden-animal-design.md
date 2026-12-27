# VR: hide the ridden animal while controlling it — design

Ticket: #34 (marxxxx/relax)

## Intent

In the VR ride view the rig sits exactly at the ridden animal's eye (`xr.js` `rideCam` → `eyeOf`).
The animal's head geometry is at/behind the near plane and pops into view close to the eyes whenever
the head moves (grazing deer, gait, dolphin leap) — disturbing. The user wants the animal completely
hidden while it is controlled in VR. Desktop ride view stays unchanged (user decision).

## Goals

- While `state.xr` is true and an animal is ridden (`state.rider`), the animal's whole group `g` is
  not rendered.
- The ride itself is unaffected: steering, gait, leap, vignette, dismount keep working; the hiding
  must NOT end the ride.
- The animal reappears the moment the ride ends (Absteigen, the animal vanishing, leaving VR).
- Slider/storm hiding still ends the ride (existing behaviour preserved).
- Desktop/mobile ride view unchanged: the animal stays visible there as today.

## Non-goals

- No change to desktop/mobile (non-VR) behaviour.
- No change to how the ride is steered or where the eye sits.
- Splash particles, speed vignette and audio stay as they are.

## Anti-goals (a failure even if it technically works)

- The ride dropping because the animal is invisible: `animals.js` today ends the ride when
  `state.rider.g.visible` is false, and the per-kind update functions skip invisible animals
  (`if(!a.g.visible)continue;` — a hidden ridden animal would freeze mid-ride).
- The kind buttons (panel + VR menu) disabling or mis-cycling while riding: `vis()`, `kindOn()` and
  `syncBtns()` all read `g.visible`.
- Reshuffling the world layout (no `rnd()` changes, no import-order change).

## Approaches (user picked A)

- **A — separate "active in the world" from "rendered" (chosen).** `updateAnimals` already computes
  per-animal visibility from the slider/storm every frame; store that as a new boolean field
  `a.shown`, and render `g.visible = a.shown && !(state.xr && a===state.rider)`. Every reader that
  means "is this animal active/available" switches from `g.visible` to `a.shown`: the four update
  skips, the ride-end check, `vis()`, `kindOn()`, `syncBtns()`. Outside VR the ride-hide term is
  always false, so desktop behaviour is bit-identical.
- B — hide only the head/anchor subtree: rejected — the user wants the animal completely hidden;
  body and legs would still pop into view when looking down.
- C — set `g.visible=false` at ride start and restore it at ride end (event-based): rejected —
  `updateAnimals` re-assigns `g.visible` from the slider every frame, so the hide would be
  overwritten within one frame; also easy to forget restoring on the vanish path.

## Behaviour (agreed)

### animals.js `updateAnimals` — one new field, two visibility concepts

```js
// per frame, for each kind array (birds, gulls, dolphins, land):
a.shown = <the slider/storm condition exactly as today>;   // "active in the world"
a.g.visible = a.shown && !(state.xr && a===state.rider);    // rendered
if(state.rider && !state.rider.shown) state.rider=null;     // slider/storm hid it -> ride ends (as today)
```

- `shown` is a plain boolean written every frame on each animal object — no allocation, no `rnd()`.
- The ride-end check reads `shown`, so the VR ride-hide never ends the ride, while slider hiding and
  gulls-in-a-storm still do (the `xr.js` vanish path keeps working through `state.rider===null`).

### All "active/available" readers switch from `g.visible` to `shown`

- The four per-kind update skips (`if(!a.g.visible)continue;` in `updateLand`/`updateBirds`/
  `updateGulls`/`updateDolphins`) → `if(!a.shown)continue;`: the hidden ridden animal keeps being
  steered and animated.
- `vis(k)` (panel kind buttons, `onKind` cycling) → filter on `a.shown`: the ridden animal still
  counts as available, so "same kind again → next animal of this kind" keeps working from the VR
  menu.
- `kindOn(id)` (VR menu greying) → reads `a.shown`.
- `syncBtns()` → `aria-pressed` reads `state.rider.shown` instead of `state.rider.g.visible`.
- `controls.js:165` (`state.watch` orbit check) needs no change: orbit only runs outside VR, where
  `g.visible===shown` always.

### xr.js / controls.js

- No change expected: `rideCam`/`eyeOf` use positions, not visibility; the vanish path fires via the
  ride-end check above. Leaving VR mid-ride sets `state.xr` false → the animal is rendered again and
  the desktop ride view continues as today (a ride goes on across entering/leaving VR).
- Verify during implementation that no further `g.visible` reader on animal groups turns up.

## Checks

- Existing Node checks that touch the area: `node tools/vrmenu-check.mjs`, `node tools/dwell-check.mjs`
  (plus `world-check`/`floor-check`/`snow-check`/`room-check` as a smoke run).
- **End to end (agreed: the agent tests).** AGENTS.md has no end-to-end section; build on the
  `tools/ground-check.mjs` pattern: serve `web/` over HTTP, drive headless Chromium over the DevTools
  protocol, use the debug handle `window.__lichtung` (`vrSim(true)`, `setMode`, `state`, `animals`):
  1. VR (`vrSim(true)`) + `state.rider` set to a land animal: after a few frames `animal.g.visible===false`,
     `state.rider` still set (ride not dropped), and the animal still moves when steered (`vrIn`).
  2. Dismount (`state.rider=null`): `g.visible===true` again.
  3. Slider hides the ridden animal (`state.animalFrac=0`): the ride ends (`state.rider===null`) —
     existing behaviour preserved.
  4. Desktop (`vrSim(false)`) + riding: `g.visible===true` — unchanged.
  Evidence: assertion output of the script; screenshots outside the repo if useful.
