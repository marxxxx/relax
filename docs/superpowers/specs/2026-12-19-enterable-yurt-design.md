# Design: Enterable yurt with a fire inside (2026-12-19)

Ticket: #28

## Intent
One of the yurts at the camp beyond the pass becomes a **cozy place to sit by the fire**: you walk in through
the open door (walk mode and VR) and find a lived-in room around a crackling fire, warm against night, rain and snow.

## Goals
- Exactly **one** yurt is enterable: `yurts[0]`, the one that already smokes from its crown (the smoke now comes from
  the fire inside). The others stay closed shells as today.
- Walk in through the doorway; the wall, furniture and fire block, the floor in between is walkable.
- A fire in a stone ring under the crown: flames, a short-range flickering warm point light, crackle audio.
  It burns in any weather (it is under a roof), at full strength.
- Indoors feels indoors: the existing `state.indoor` blend (fog, sun, sky tint, muffled wind/rain/surf/river) applies
  inside the yurt; rain and snow particles stay outside; the interior shows no snow cover or puddles.
- Decoration (the builder's taste within this list): felt-lined inner wall with an ornament band; roof lining visible
  from inside with radial rafter poles up to the crown ring; felt floor and a couple of patterned rugs; low beds/benches
  along the wall with furs and cushions; a painted chest; a low table with teapot and bowls; a kettle by the fire; a
  wall hanging.
- VR: a viewpoint **"Jurte"** (sitting spot by the fire, looking at it); teleport by gaze works inside.

## Non-goals
- No sitting/interaction mechanic, no door that opens/closes (it stands open), no other yurts opened.
- No shadow-casting fire light, no change to the outdoor camp fire.

## Anti-goals
- Reshuffling the world layout: the interior uses `hash()`/fixed values, **no `rnd()` calls**, and the existing `rnd()`
  calls in `valley.js` stay exactly as they are.
- Noticeable cost on mobile: one extra shadowless point light, a handful of meshes (merged/shared where it is cheap).

## Approaches (lighting the room)
- **A. Short-range point light without shadows** (~4 m reach, flickering) — **picked**. Cheap (like the cabin lantern);
  at night a little glow spills onto the ground just outside the wall, which reads as light through the felt.
- B. The same light with a shadow cube — no leak, but every lit pixel everywhere pays a shadow lookup plus 6 passes;
  off on mobile anyway. Rejected: too costly for one room.
- C. No light, glow faked with flame particles and emissive interior surfaces — cheapest, but the fire lights nothing
  and the room looks flat. Rejected.

## Design
- **Where:** all in `valley.js` (the yurts' home; `updateValley` already runs per frame), a new section after the yurts.
  No new module, so no new load step / modulepreload. (Changed from the chat, where a new module was suggested:
  `valley.js` already has the per-frame hook and the yurt data, a module would add plumbing only.)
- **Shell of the open yurt:** roof gets an inner lining (back faces visible from inside), door swung open, felt flap
  rolled up over the doorway. Instead of its solid collision circle: small colliders around the wall with a gap at
  the door, plus colliders for the fire ring and furniture.
- **Rooms registry in `collision.js`:** `ROOMS` = `[x, z, r, floorY]` circles. `isInside` is true inside a room as
  well as the cabin; `floorAt` returns the room's floor (felt disk level) inside it. `precipitation.js` hides
  drops/flakes under a room's roof like it does for the cabin. `valley.js` pushes the yurt.
- **Fire:** flame emitter (`effects.js`) that ignores the rain-dampened `fireScale` (a flag on the emitter); the light
  flickers in `updateValley`. Crackle: `audio.js` also crackles near the yurt fire — its position reaches audio through
  a shared mutable object (no static import of `valley.js` from an earlier module, that would change evaluation
  order and the world layout).
- **VR:** `xr.js` (loads after `valley.js`) adds the "Jurte" view from the exported yurt position.
- Interior materials are plain `std(...)` (not `weatherize`d), so no snow/wetness indoors.

## Testing
- Existing checks stay green: `world-check`, `floor-check` (incl. `--mobile`), `snow-check`, `dwell-check`, `vrmenu-check`.
- End to end by the agent (Playwright, `web/` served locally, `window.__lichtung`): walk through the doorway into the
  yurt in walk mode, screenshots inside by day and night and in rain (no drops inside, `state.indoor`→1), cannot walk
  through the wall, VR "Jurte" viewpoint via `vrSim`, no console errors, the rest of the camp unchanged.

## Left to the builder
Exact dimensions, colours, textures and furniture layout; light colour/intensity/range tuning; collider spacing.
