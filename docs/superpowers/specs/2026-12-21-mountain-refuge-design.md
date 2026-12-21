# Design: Mountain refuge cabin near the summit (2026-12-21)

Ticket: #38

## Intent
A **cozy mountain refuge** (Berghütte) sits near the first summit (SUMMITS[0], the "Gipfel" at the end of
the north trail). Climbers who walk up the mountain trail find a small stone-and-timber bothy they can enter:
inside, an open fire crackles in a stone hearth, candles glow on the walls, furs lie on the benches — a warm,
lived-in shelter against wind, weather and night at 24 m altitude.

## Goals
- A small single-room refuge (~5–6 m diameter) near `SUMMITS[0]` (~24 m elevation), placed a few metres off the
  exact summit point so the existing VR "Gipfel" viewpoint still works.
- Walk in through a doorway (walk mode and VR); stone walls, furniture and hearth block, the floor is walkable.
- **Open fire** in a stone hearth: flames (`addEmitter('flame',...,{dry:true})`), a flickering warm point light
  (shadowless, like the yurt fire), crackle audio (`CRACKLE`).
- **Candles**: 2–3 small candles with tiny emissive flames and a very short-range warm point light each (or one
  shared low-intensity light for all candles) on a shelf / table / wall niche.
- **Cozy interior**: timber-lined walls, a couple of benches/bunks with furs and cushions, a small table, a kettle
  by the fire, a shelf with a few items. Warm wood tones, rug on the floor.
- Indoors feels indoors: `state.indoor` blend applies; rain/snow stay outside (`addRoom` + `covered`).
- VR: a new viewpoint **"Berghütte"** (inside, by the fire) added to `VIEWS` in `xr.js`; teleport by gaze works inside.
- A wisp of smoke from the roof (like the yurt crown smoke) so it's visible from below as a destination.

## Non-goals
- No second storey, no balcony, no windows glowing at night (or at most one small window).
- No shadow-casting fire light (same reasoning as the yurt: too costly for one room).
- No interaction mechanic (no sitting, no door that opens/closes — it stands open).
- No change to the other two summits.

## Anti-goals
- **No `rnd()` calls** — the new module uses `hash()`/fixed values only, so the seeded world layout is untouched.
  The module is imported after `valley.js` (which is already last among world modules) and before `xr.js`.
- No noticeable cost on mobile: one shadowless fire light + one shared candle light, a handful of meshes.

## Approaches (module placement)
- **A. New module `refuge.js`** imported in `main.js` between `valley.js` and `xr.js` — **picked**. Clean separation;
  `valley.js` is already 400+ lines. The module uses no `rnd()`, so import order relative to earlier modules doesn't
  matter; it must come before `xr.js` which imports its exported position for the VR view. Needs a new load step
  and a `modulepreload` link in `index.html`.
- B. Add to `valley.js` — no new load step, but `valley.js` is the far-world module (yurt camp, rivers, plain);
  a mountain refuge is thematically and geographically distinct. Rejected: wrong home.
- C. Add to `cabin.js`/`interior.js` — those are the forest cabin's modules, tied to `house.js` dimensions.
  Rejected: different structure, different location.

## Approaches (structure)
- **A. Stone-walled round bothy (like the yurt but stone)** — cylindrical stone wall ~2.8 m radius, conical or
  shallow-pitched roof, doorway gap. Reuses the yurt's `addRoom` pattern directly. **Picked**: proven pattern,
  simple collision, fits the "refuge" feel.
- B. Rectangular stone cabin — more "cabin" like but needs custom wall-with-opening code (like `cabin.js`
  `wallX`/`wallZ`), more complex collision. Rejected: more code for marginal gain.

## Design
- **New module `web/js/refuge.js`**, imported in `main.js` after `valley.js`, before `xr.js`. Added to
  `index.html` modulepreload list. Export `REFUGE={x,z,floorY,fx,fz,sx,sz,light,inner}` (same shape as `YURT`).
- **Location**: near `SUMMITS[0]` at ~(-4.5, -297.5). Exact spot picked for flatness (using `footY`/`meshHeight`)
  a few metres from the summit point, on the trail side so arrivals see it. Door faces the trail approach.
- **Shell**: cylindrical stone wall (radius ~2.8 m, height ~2.4 m) with a doorway gap (same `DOOR_G` technique
  as the yurt); conical roof (stone or dark timber shingle); a small stone chimney stub with a smoke emitter.
  Walls go down to `footY` (lowest ground under the rim) so nothing floats on the slope.
- **Room**: `addRoom(x,z,r,floorY,dirX,dirZ,doorW,roof)` — wall ring of small circles with a door gap, floor
  at the highest ground inside + a small step, rain/snow hidden under the roof.
- **Fire**: central or wall-side stone hearth — stone ring, charred logs, ember disk (emissive), flame emitter
  (`dry:true`), flickering shadowless point light (~3.5 m range, warm orange), `CRACKLE` entry.
- **Candles**: 2–3 candle meshes (small cylinder + tiny emissive flame sphere) on a wall shelf and the table;
  one shared low-intensity warm point light (~2 m range) positioned among them, softly flickering.
- **Furnishing** (fixed positions, `hash()` for variation): timber lining on the inner wall (back-side cylinder
  with a wood texture), plank floor disk, a rug, two benches/bunks along the wall with furs (`FUR_BROWN`,
  `FUR_CREAM` from `interior.js`) and cushions, a small table with a kettle and a cup, a wall shelf with the
  candles and a lantern, a wall hanging or two. All plain `std(...)` materials (not `weatherize`d) — no snow
  or wetness indoors.
- **Interior visibility**: furnishing goes into an `inner` group hidden beyond ~40 m (same as `YURT.inner`).
- **VR**: `xr.js` adds `['Berghütte', REFUGE.sx, REFUGE.sz, REFUGE.fx, REFUGE.fz, REFUGE.floorY]` to `VIEWS`.
- **Per-frame**: `updateRefuge(dt,env)` exported and called from `main.js` tick — flickers the fire light and
  candle light, toggles `inner.visible` by camera distance. Added to the tick order after `updateValley`.

## Testing
- Existing checks stay green: `world-check`, `floor-check` (incl. `--mobile`), `snow-check`, `dwell-check`,
  `vrmenu-check`, `room-check`, `ground-check`.
- End to end by the agent (Playwright, `web/` served locally, `window.__lichtung`): walk up the north trail to
  the refuge, walk through the doorway in walk mode, screenshots inside by day and night (fire + candles glowing,
  `state.indoor`→1, no rain/snow inside), cannot walk through walls, VR "Berghütte" viewpoint via `vrSim`,
  no console errors, the rest of the world unchanged (world-check baseline identical).

## Left to the builder
Exact position offset from the summit, dimensions, stone/wood colours and textures, furniture layout, light
colour/intensity/range tuning, collider spacing, candle count and placement.

---

# Addendum 2 (2026-12-21, review feedback): alpine Blockhaus instead of the round bothy, TDD

Review feedback on the first implementation (round stone bothy): the summit cairn stood in front of the door,
no windows were visible, the conical roof did not fit — and the user wants an **alpine mountain hut in the
style of Austria/Switzerland/Germany, not a yurt-like round build**, with the points implemented **TDD**
against a new test suite.

## Agreed changes
- **Style**: rectangular log Blockhaus (4.8 × 4.0 m footprint) with crossed corner notches, gabled roof
  (ridge along the facade, ~24° pitch, eave/gable overhangs, ridge beam, purlin ends, barge boards, rafter
  tails), boarded gable triangles, stone plinth foundation on the slope, stone chimney with smoke on the
  south gable, porch canopy over the door, wooden steps up to the door (~0.8 m rise).
- **Windows**: 6 real openings (2 facade flanking the door, 1 back, 1 per gable + 1 small gable window) with
  frames, cross mullions, green shutters (facade/back) and flower boxes (facade/south gable). Panes face
  outward only and glow with the fire at night (`env.glow` × flicker) plus a warm spill light in front —
  visible from the trail.
- **Cairn**: the big summit cairn moves off the summit point (`SUMMIT_CAIRN_OFF` in `world.js`, placed by
  `props.js`) so it never blocks the door; `tools/refuge-check.mjs` asserts the clearance.
- **Site**: centre `SUMMITS[0] + (3, −3)`, door facing world −x (west, toward the north trail) — chosen by
  probing the terrain: flattest walkable spot near the trail with a walkable approach and the facade visible
  from the trail. Floor lies on the highest ground under the footprint (adapts to the device terrain grid).
- **TDD**: new pure module `web/js/refugePlan.js` (all layout math, no three, no rnd) + new suite
  `tools/refuge-check.mjs [--mobile]` (site, courses, gable boards, roof, cairn clearance, rectangular room
  collision, source invariants). `collision.js` `addRoom` gained an optional 9th argument `rect={hw,hd}`:
  axis-aligned wall boxes with the door gap (circle rooms unchanged). `refuge.js` only builds meshes from
  the plan. All existing checks plus ground-check (both grids) stay green; world layout unchanged (no rnd).
