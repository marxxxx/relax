# Star greeting — "Frohe Weihnachten Elias" in the night sky

**Date:** 2026-12-24
**Branch:** `42_star_greeting`

## Intent

A Christmas surprise for a child (Elias): at night the stars form the words "Frohe Weihnachten" and, below, "Elias". It should look impressive, magical and playful, sparkle and move.

## Goals

- Every night, without any button: when it gets dark, stars fly in from across the sky on swirling arcs with short glitter trails and assemble the letters (left to right, "Elias" last). At dawn they drift back out into the sky.
- While formed: each star twinkles in its own rhythm, with occasional bright four-ray flashes; colours drift between white, gold, ice blue and pink ("Elias" mostly gold); the text breathes with a slow wave; every few seconds a glitter wave sweeps across it; now and then a shooting star crosses it; a big rotating eight-ray star is the dot on the "i" of "Elias".
- Placed in the default view direction (over the lake), low enough to be seen from the start view.
- Works on desktop, mobile (fewer stars) and VR (built-in path).
- Clouds dim it (but don't erase it); regular stars, moon and aurora stay unchanged.

## Non-goals

- No toggle, no save state, no VR menu entry (it simply belongs to the night).
- No sound.

## Approaches

1. **Mask in the sky shader** (text texture sampled in `sky.js`): cheap, but stars can't fly in; it would only light up pixels.
2. **Own `THREE.Points` layer (chosen)**: one draw call, all animation in the vertex shader from a few uniforms; stars sampled from a canvas-rendered text; additive, drawn right after the sky, no depth write, so `post.js` treats the pixels as sky (bloom on bright cores).
3. **Sprites/meshes per star**: flexible but hundreds of objects and draw calls; no benefit over 2.

## Design (builder's calls)

- New module `web/js/stargreet.js`, loaded after `refuge.js` (uses no `rnd()`: deterministic `hash` from `util.js`), added to `index.html` modulepreloads; `updateStarGreet(dt,env)` called in `tick` after `updateEnvironment`.
- Text lies on a tangent plane around a centre direction (gnomonic: `dir=normalize(C+x·R+y·U)`), points at radius 1500 around the camera (the group follows `sky.position`).
- Per point attributes: target and start coords, seed, kind (line 1 / Elias / big star / meteor trail), lag (ghost trail index / trail position). Formation progress `uForm` (0..1, ~12 s up when night, ~7 s down at dawn) driven in JS; per-star delay from its x position.
- Point size in pixels from angular size × projection × current viewport height (set in `onBeforeRender`, so it is right per VR eye and under adaptive resolution).
