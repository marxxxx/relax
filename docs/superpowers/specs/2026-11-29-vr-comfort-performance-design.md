# Design: VR comfort, performance and look without the post pass (2026-11-29)

Agreed in chat on 2026-11-29. Ticket: #19.

## Intent
VR (WebXR `immersive-vr`, phone in a Cardboard viewer; test device Samsung Galaxy S23) works, but
users get dizzy after a while. Likely causes found in the code: frame drops in dense spots, no
anti-aliasing in VR at all (shimmering grass/branches), a head-locked reticle at a fixed 1 m drawn
over everything (vergence conflict when looking at distant things), head-locked text. Second goal:
VR has no post pass, so it loses height fog, colour grade and bloom — bring a cheap version back.

## Goals
1. **VR start profile** (set before `setSession`): framebuffer scale factor (mobile ≈ .85, else 1);
   request MSAA for the XR layer (the canvas context has `antialias:false`, which r128's
   `WebXRManager` copies into `XRWebGLLayer`) by reporting `antialias:true` from
   `gl.getContextAttributes` only during `setSession`.
2. **Sky early-z (all paths)**: the sky sphere draws *after* the opaque scene at the far plane
   (`gl_Position.z = gl_Position.w`, high `renderOrder`, depth test on, depth write off), so its
   5-octave cloud shader only runs on pixels nothing else covers. Looks identical; depth buffer
   for the post pass is unchanged (sky never wrote depth).
3. **Adaptive VR quality**: measure XR frame intervals; count frames slower than ~1.5× the best
   observed interval. Sustained drops step a level up, a long clean stretch steps down, a step up
   that immediately drops again is blocked for a while (same idea as `adaptRes`). Levels:
   0 full · 1 sun shadow map every 2nd frame · 2 + grass chunks beyond ~25 m hidden + sky clouds
   3 octaves · 3 shadow maps every 6th frame. (Never toggles `shadowMap.enabled` — that would
   recompile every material mid-session.) Everything resets on session end.
4. **Debug readout**: `__lichtung.vrStats=true` shows fps + level in VR (via the VR label).
5. **Comfort**: the reticle sits at the gaze-hit distance (floor hit, else ~8 m), eased, scaled to
   keep its angular size. The text label is world-locked: ~2.2 m in front at the head's yaw, slightly
   below eye level, and only follows (eased) when the head turns more than ~25° away.
6. **Look without the post pass** (VR and the WebGL1 path, i.e. whenever `scene.fog` is `fogX`):
   - **Height fog**: patch `THREE.ShaderChunk` fog chunks at load (before any material compiles).
     Vertex: world-space ray from camera = `Rᵀ·mvPosition.xyz` (rows via `dot(viewMatrix[i].xyz, …)`,
     GLSL ES 1.0-safe). Fragment: the same analytic height fog as `post.js` comp (start distance,
     falloff, haze, sun-tinted fog colour). Extra uniforms are shared by reference: plain `{x,y,z}`
     objects survive `cloneUniforms` and `setValueV3f` reads `.x/.y/.z`; added to
     `UniformsLib.fog` and every `ShaderLib` entry with fog. Water (`WATER_TAIL`) uses the same
     fog function. `environment.js` feeds both paths from one set of values.
   - **Colour grade**: switch the built-in path from `ACESFilmicToneMapping` to `CustomToneMapping`
     with ACES + approx. sRGB-space grade (saturation, shadow/highlight tints, light S-curve) like
     `post.js`; uniforms shared the same way (`vec4`s). A strength of 0 (= uniform missing from a
     material) falls back to plain ACES, so no material can turn black. Sky, sea, lake and river
     get the uniforms explicitly.
   - **Glow**: additive sprites for sun/moon (bloom stand-in, depth-tested) and the campfire, only
     when the built-in path is active; intensity follows sun/moon, cloud cover, fire scale.

## Non-goals
Spatial audio, VR menu, controller/6DoF support, iOS stereo fallback (separate ideas from the same
list). No change to the desktop WebGL2 post look (except the invisible sky draw order). No new
`rnd()` calls, no import-order change.

## Constraints
three r128 (no `setFoveation`, framebuffer scale only before a session); no build step; dense code
style; `isMobile` profile already disables point-light shadows and halves the sun shadow map.

## Approaches
- **A (chosen): start profile + in-session adaptive levels.** Resolution/MSAA fixed at start,
  shadow cadence / grass distance / sky detail adapt.
- B: fixed profile only — simpler, but either wastes quality or still drops in dense spots.
- C: change resolution mid-session by recreating the XR layer — not supported by r128, visible
  pops. Rejected.
- Look: per-eye post pass rejected (hard in r128, costs the performance we're trying to win).

## Left to the builder
Exact thresholds/timings of the adaptive loop, glow sprite sizes/intensities, fog/grade tuning so
the built-in path visually approaches the post look.

## Testing
Agent: start the app with Playwright, check console/no shader errors, desktop post path unchanged,
WebGL1-style built-in path (toggle `useBuiltIn(true)` from the console) renders with fog/grade/glow.
User: real VR on the S23 (dizziness, fps readout, levels).
