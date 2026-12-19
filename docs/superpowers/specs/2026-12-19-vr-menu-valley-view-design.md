# VR: valley viewpoint, feet menu (weather, animals), riding animals by gaze — design

Ticket: #26 (marxxxx/relax)

## Intent

In VR (phone in a Cardboard-style headset: 3DoF head rotation, one tap) the user can currently only teleport and cycle viewpoints. Everything else — weather, riding an animal — needs the HTML panel, which is invisible in the headset. The user wants to use the whole scene without taking the headset off:

1. a new viewpoint by the river next to the yurt camp in the far valley, reachable via the existing "look ahead/up + tap → next place" cycle;
2. a menu that appears after looking at your feet for a while;
3. from that menu: switch the weather, and pick an animal to ride — and actually steer it in VR.

## Goals

- New VIEWS entry **"Jurten am Fluss"** on the west bank of the main river beside the yurt camp, with yurts and river both in view.
- **Feet look opens a 3D menu** (gaze dwell); items picked by gaze dwell or tap.
- Menu holds the 7 **weather** presets and the 5 **animal kinds**, plus **Absteigen** (only active while riding) and **Schließen**.
- **Riding by gaze in VR** for all five kinds, reusing the existing ride code in `animals.js`.

## Non-goals

- No time-of-day, time-speed, animal-count or "leave VR" entries (user chose weather + animals only).
- No change to desktop/mobile (non-VR) behaviour: panel, riding, walking stay as they are.
- No new dependency; no DOM-to-texture rendering.

## Anti-goals (a failure even if it technically works)

- Motion sickness: the world turning on its own, camera bob or roll, sudden jerks while riding.
- Accidental triggers: the menu opening while just glancing down, teleporting to your own feet when looking down, a menu item firing while the gaze sweeps across it, the animal turning toward the menu while you read it.
- Reshuffling the world layout (no `rnd()` calls, no import-order change of world modules).

## Approaches (user picked A)

- **A — new `vrmenu.js` + pure logic module + gaze-fed ride input (chosen).** One canvas texture on one plane (same technique as the existing VR label), gaze ray → plane hit → button; canvas redrawn only when highlight/progress/state changes (one draw call). Feet-look and button-dwell logic as a pure module (no THREE, no DOM) checked by a Node script, like `dwell.js` / `tools/dwell-check.mjs`. Riding feeds the existing `rideLand`/`rideFly`/dolphin code through `moveAxes()` + `rideCtl`, so desktop riding is untouched.
- B — everything in `xr.js`: same behaviour, but `xr.js` roughly doubles and mixes teleport, quality adaptation, menu and riding. Rejected.
- C — one mesh + canvas per button, `THREE.Raycaster` picking: ~15 textures/draw calls and more code, no visible gain. Rejected.

## Behaviour (agreed)

### Viewpoint "Jurten am Fluss"
- Spot ≈ (507, 17): west bank of the main river (at z=17 the water spans x≈510–526, so ~3 m from the water; the camp fence is at 30 m from `CAMP`=(468,16), the river centre ~38 m east of it). Look-at ≈ (478, 42), i.e. north-west: nearest yurts on the left, the river (upstream) on the right. Exact numbers are the builder's to tune so both are in view (verify by screenshot).
- Placed in the `VIEWS` cycle after "Gipfel" (geographically: from the summit down into the valley). Uses the existing `spot()` search and fade.

### Feet look → menu opens
- Condition: head pitch below **−60°** (gaze `dir.y < −0.87`) — no 4° cone, the feet zone is large and head jitter must not reset it.
- Held for **1.5 s** (same as `DWELL`) → menu opens. Pitch back above the threshold resets the progress.
- Feedback: an amber ring with a filling arc on the ground at the gaze hit point (reuse the ring/fill meshes, recoloured). The white teleport ring is not shown in the feet zone.
- **Teleport is off in the feet zone** (no dwell, tap does nothing) — so looking down never jumps to your own feet.
- After opening (or closing via feet look), the feet look re-arms only once the pitch has come back above the threshold (with a little hysteresis, e.g. −50°).
- Works on foot and while riding. For birds/gulls: looking steeply down also dives (pitch is clamped), and after 1.5 s the menu opens — accepted.

### The menu
```
 ┌───────────────────── Menü ──────────────────────┐
 │  ☀️ Klar   ⛅ Bewölkt  🌧️ Regen   ⛈️ Gewitter     │
 │  💨 Sturm  ❄️ Schnee   🌫️ Nebel                   │
 │  🦊 Fuchs  🦌 Reh   🐦 Vogel   🕊️ Möwe   🐬 Delfin   │
 │  [ Absteigen ]                     [ Schließen ]  │
 └──────────────────────────────────────────────────┘
```
- Opens ~1.8 m ahead in the head's yaw at the moment the feet look started, a bit below eye level (~−0.35 m), facing the viewer. Parented to the **rig**: it stays put in the world while standing and travels with you while riding, but never rotates with the head.
- **Gaze at a button** → highlight + fill; selection after **1.0 s** of continuous gaze on the same button. Gaze moving to another button or off the panel resets. A button that just fired fires again only after the gaze left it.
- **Tap** while gazing at a button selects it at once. Tap while the menu is open but not on a button does nothing (no viewpoint cycling, no ride action).
- Weather buttons: active preset highlighted (follows `state.wKey`, so it is right after a resume too); selecting sets `state.wKey` exactly like the desktop chips (incl. `gewitter` → `state.nextBolt=state.T+2.5`) and closes the menu.
- Animal buttons: disabled (greyed, cannot fire) when the "Tiere" slider hides every animal of that kind; the kind being ridden is highlighted. Selecting starts riding the first visible animal of that kind; selecting the ridden kind again switches to the next animal of that kind (desktop `onKind` behaviour). The menu closes, and the ride starts with a short fade.
- **Absteigen**: greyed unless riding. Ends the ride (see below) and closes.
- **Schließen**: closes.
- Also closes on: a feet look while open, or the gaze being off the panel for **3 s**.
- While open: no teleport dwell, no viewpoint cycling, ride input frozen (see riding).
- Label texts German. Emoji on canvas as on the desktop chips.

### Riding by gaze (VR only)
- Steering: while moving, the animal turns smoothly toward the **gaze yaw** (world yaw of the head). A fox/deer in *stehen* does **not** turn (the eye sits ~0.5 m ahead of the body's pivot, so turning on the spot would swing the view with every look around) — you look around freely, and after a tap it gradually turns toward your gaze as it moves (builder-check finding, Claude's call). Dead zone ≈ ±10° so small head movements don't make it wobble; turn rate capped (≈1.2 rad/s). Looking behind you turns it around gradually. The rig yaw does **not** follow the animal: the world never rotates on its own; you turn your head (or body) to steer.
- Birds/gulls: flight pitch follows head pitch (clamped to about ±0.6 rad, smoothed).
- **Tap** while riding (and menu closed):
  - fox, deer: cycles **stehen → gehen → rennen → stehen**; the ride starts in *stehen* so you can look around first;
  - bird, gull: toggles **fast flight** (always flying);
  - dolphin: swims on its own (forward), tap = **leap**, as on desktop.
- While riding: no teleport dwell, no viewpoint cycling, the teleport ring is hidden.
- Camera: the rig sits at the animal's eye (`anchor` × `eyeOff`, as the desktop ride camera), x/z exact, **y low-pass smoothed** (no gait bob) and never below the ground/water surface; **dolphin: the eye stays at water level during a leap** (user's choice — the leap shows as splash, body pitch and a slight horizon dip, no 3–4 m lift); no roll, no pitch from the animal's body — the head alone sets the view.
- Comfort: a soft dark **vignette** at the view's edges, fading in with the ridden animal's speed (0 when standing), only in VR.
- While the menu is open: steering input frozen — land animals stand still (their stehen/gehen/rennen state resumes when the menu closes), birds/gulls keep straight and level out, dolphin keeps swimming straight.
- **Absteigen**: fade; the player is put on foot at the nearest walkable spot to the animal (for birds over land/sea and dolphins: the nearest shore / walkable ground, a wider search than `spot()`'s 4 m); the ride ends (`state.rider=null`, the animal returns to its own behaviour via the existing release in `animals.js`).
- The ridden animal disappearing (slider, gulls in storms) ends the ride as today; in VR the player is then put on foot as with Absteigen.
- Entering VR while riding on desktop continues the ride in VR (today `enter()` drops it); leaving VR while riding continues it with the desktop ride camera.
- Entry hint updated to mention the feet look, e.g. `Boden anschauen: Sprung · Auf die Füße schauen: Menü\nGeradeaus schauen + tippen: nächster Ort`.

## Constraints

- three 0.187, built-in render path in VR: HUD meshes `fog:false`, `toneMapped:false`, `depthTest:false`, high `renderOrder` (like the existing ring/label); canvas texture `colorSpace=SRGBColorSpace` like the label.
- `xr.js` loads after `animals.js` and `valley.js` in `main.js`, so the new modules (imported from `xr.js`) may import from them; **no `rnd()`** calls anywhere new; no change of the world-module import order.
- New modules: add `<link rel="modulepreload">` in `web/index.html`; imports in the `from './x.js'` form (cache-busting regex).
- Camera world position in VR comes from `getWorldPosition` (camera sits in `rig`).
- `controls.js` must not walk the player with the synthesized VR ride input (in VR while riding the walking branch of `updateCamera` must not move the player).
- Mobile performance: the menu is one plane + one canvas (≤1024 px wide), hidden when closed; the vignette is one mesh; nothing per-frame allocates.
- Dense code style, German UI text; `// ---------- section ----------` headers.
- AGENTS.md: document the new VR behaviour and modules (Architecture → VR bullet, Development → new check).

## Testing (agreed)

- Agent: Node check for the pure logic (new `tools/…-check.mjs`: feet look progress/reset/re-arm, button dwell, reset on change, no refire without leaving, disabled buttons, hit mapping u/v → button); existing checks still pass; the page loads in Playwright without console errors and the desktop UI is unchanged; screenshot of the new viewpoint (via `window.__lichtung` — e.g. placing the camera at the spot in walk mode).
- User: tests in the headset (real WebXR cannot run in the automated browser).

## Left to the builder

- Exact viewpoint coordinates/look-at (within "west bank, yurts and river in view"), button layout/sizes/colours, panel size and distance, ring colour, vignette look, exact turn-rate/dead-zone/smoothing constants, how the pure module is split from `vrmenu.js`, and how VR ride input reaches `moveAxes()`/`rideCtl` (e.g. a VR input object read by `moveAxes()` while `state.xr && state.rider`).
