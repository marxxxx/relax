# Horses and sheep in the yurt valley

**Ticket:** #42 · **Status:** approved 2026-12-27 · **Branch:** `42_horses_and_sheep`

## Intent
Make the valley feel alive and worth travelling to (our reading, confirmed): horses and sheep around the yurts, steerable
like the fox and deer on desktop and in VR, at no cost while the valley is out of sight. Built test-first.

## What gets built
- **Animals:** about 5 horses in mixed coat colours and 10 sheep at the default "Tiere" slider position (50 %), fewer on phones.
  Two loose groups near the yurts; they graze, wander and shy away from a walker. The slider covers them.
- **Steering:** "Pferd" and "Schaf" in the panel and the VR menu (animals on two rows there). Picking one takes you to the valley.
  Controls as for the deer; the horse gallops clearly faster than the deer (5 m/s), the sheep trots slower.
- **Valley bounds:** ridden or not, they stay in the valley, out of deep river water, yurts, trees and steep slopes. The ford can be waded.
- **Rendering:** farther than 250 m from the camera an animal is neither drawn nor animated, except the ridden one. Closer up, three's
  frustum culling skips those outside the view. Few meshes per animal (one per moving part).
- **Tests:** Node's built-in runner (`node --test`), files in `tests/*.test.mjs`, no packages. Existing `tools/*-check.mjs` stay
  scripts; only the VR menu check's expected values follow the new layout.
- **End to end:** the agent tests in a browser (desktop and `vrSim`) with screenshots; the real headset is left to the user.

## Why 250 m
Line-of-sight probe over `heightAt`: the camp is hidden from the clearing and all three summits, and visible from the pass at 166 m.
Only a bird high over the clearing sees it, from 468 m, where a sheep is 1–2 px.

## Approaches
1. **Distance limit per animal** (picked): one comparison per animal and frame; matches real visibility here.
2. Line-of-sight rays against the terrain: exact, but costs height samples every frame for no visible gain.
3. Frustum culling only: draws herds hidden behind the mountains and keeps animating them.

## Non-goals
Riding a horse out of the valley; animal sounds; mounted-rider visuals; porting the old checks; saving a ride.

## Constraints
No new `rnd()` call while the scene is built (the valley's layout follows from the sequence). Models stand on the rendered ground (`meshHeight`).
