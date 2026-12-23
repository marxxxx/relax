# Aurora Borealis — Night Sky Toggle

**Ticket:** #40
**Date:** 2026-12-23
**Branch:** `40_aurora_toggle`

## Requirement

Add an aurora borealis (northern lights) effect to the night sky that can be toggled on/off from the control panel. The aurora appears as a green/teal wavy band in the sky shader, visible only at night, with subtle animated movement. The setting persists across save/resume. Default: off.

## Design

### 1. Sky shader (`web/js/sky.js`)

Add a new uniform `uAurora` (float, 0..1) to `skyU`. In the fragment shader, after the star field and before the cloud layer, add an aurora band:

- A wavy horizontal band in the upper sky (y > 0.1), using the existing `fbm`/`n2` noise functions
- Green-to-teal color gradient (`vec3(0.1, 0.8, 0.4)` to `vec3(0.2, 0.6, 0.8)`)
- Animated vertical rays using `uTime` for subtle movement
- Intensity scaled by `uAurora` uniform and the night factor (already computed as `uStars`)
- Fades out near the horizon and at high cloud cover

```glsl
// Aurora borealis: wavy green/teal band in the night sky
float au = uAurora * uStars * (1.0 - uCloud * 0.7);
if(au > 0.01 && y > 0.05){
  vec2 ap = vec2(d.x * 3.0 + uTime * 0.02, y * 8.0 - uTime * 0.05);
  float band = fbm(ap * 1.5);
  float ray = fbm(ap * vec2(8.0, 2.0) + uTime * 0.03);
  float aur = smoothstep(0.3, 0.7, band) * smoothstep(0.1, 0.5, y) * (1.0 - smoothstep(0.6, 0.9, y));
  vec3 auCol = mix(vec3(0.1, 0.8, 0.4), vec3(0.2, 0.5, 0.9), ray);
  col += auCol * aur * au * (0.6 + 0.4 * ray);
}
```

### 2. State (`web/js/state.js`)

Add `aurora:false` to the `state` object.

### 3. Environment (`web/js/environment.js`)

In `updateEnvironment`, set `skyU.uAurora.value` based on `state.aurora` — smooth transition (lerp toward target over ~1 second) so toggling fades in/out gracefully.

### 4. UI (`web/js/ui.js` + `web/index.html`)

Add a new chip row below the weather chips:

```html
<div class="weather" role="group" aria-label="Aurora">
  <button class="chip" id="auroraBtn" aria-pressed="false"><span>🌌</span>Aurora</button>
</div>
```

In `ui.js`, wire the button to toggle `state.aurora` and update `aria-pressed`.

### 5. Save/Resume (`web/js/save.js`)

Add `aurora:state.aurora` to the saved data object. On restore, read `data.aurora` (default `false` for older saves).

## What explicitly does NOT change

- No new module — all changes are in existing files
- No new dependency
- No VR menu changes (the VR gaze menu is separate; aurora toggle is desktop panel only for now)
- No changes to weather presets — aurora is independent of weather
- No audio changes

## Checks

- `node tools/world-check.mjs` — terrain unaffected
- `node tools/refuge-check.mjs` — refuge unaffected
- Visual: aurora appears at night when toggled on, fades in/out smoothly, persists across reload
- E2E: agent tests in headless Chromium

## Architecture decision

None — this is a local change following existing patterns (uniform + state field + UI chip + save field).
