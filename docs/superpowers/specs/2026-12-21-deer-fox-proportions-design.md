# Deer and fox with realistic proportions — design

Ticket: #36

## Intent

The land animals look plump and toy-like; the deer in particular do not resemble roe deer (Rehe) at all.
Current causes, all in `makeDeer`/`makeFox` (`animals.js`): the body is a fat ellipsoid (deer width ≈ height),
the head is a ball sitting directly on the body with no neck geometry, the legs are straight untapered
cylinders (the deer's even float 5 cm above the ground), the snout is a party-hat cone, and the deer wears a
sticking-out white tail cone — roe deer have no visible tail, only a white rump patch ("Mirror").

## Goals

- The deer reads as a roe deer at a glance, still in the scene's low-poly primitive style: slim wedge-shaped
  body (clearly narrower than deep), deep chest, rounded haunches, long slender tapered legs standing exactly
  on the ground, a real neck carrying a small wedge-shaped head with large side eyes, big ears, white rump
  patch and throat patch, short rough antlers on the stag.
- The fox reads as a red fox: slimmer body, longer legs with dark "stockings", sharp snout, big triangular
  ears, and above all a bushy tail with a white tip (today: a thin cone).
- Grazing actually looks like grazing: the deer lowers its whole neck until the muzzle is near knee height
  (today the head only nods at withers height); the fox lowers its head to sniff the ground.
- Riding still works: camera/eye position (`anchor`/`eyeOff`) sits at the new eyes; VR ride, flee, wander and
  the animal slider are unchanged.

## Non-goals

- No change to behaviour, speeds, counts, placement or the UI; birds, gulls and dolphins stay as they are.
- No smoother shading or higher segment counts — the flat-shaded low-poly look stays.
- No new files, modules or assets; everything stays primitive geometry in `animals.js`.

## Approaches

- **Retune the primitive builders** (picked) vs. loading a glTF model (rejected: the project ships no assets
  and has no build step; a model + loader would be a new dependency and deployment concern) vs. only adding
  segments/smooth shading (rejected: keeps the plump silhouette, contradicts the low-poly style).
- Roe deer ("Reh", the UI name) as the model, not red deer: smaller, slimmer, no visible tail, short antlers.

## Design

All numbers in metres, model faces +z, ground at y=0. Builders stay free of `rnd()` and the placement code is
untouched — `valley.js` is imported after `animals.js` and its layout depends on the shared seeded `rnd()`
sequence, so the number and order of `rnd()` calls in `animals.js` must not change.

- **Deer** (`makeDeer`, doe; stag adds antlers; ~19 meshes, stag ~25, today ~15/21):
  - Legs: 4× tapered cylinder (r .023→.013, length .48) at x ±.085, z +.22/−.24, bottom exactly at y=0
    (fixes the current 5 cm float); coat colour like the body, no separate hoof meshes.
  - Haunches: 2× flattened sphere (r .075) over the hip at (±.085, .44, −.24).
  - Body: sphere r .19 scaled (.72, .82, 1.75) at (0, .62, −.02) → w .27 × h .31 × l .66, back at y .77
    (today: w .48 × h .44 — nearly round). Deep chest: sphere r .13 at (0, .56, .20).
  - White rump patch: flattened cream sphere at (0, .62, −.345); no protruding tail — `tailG` keeps only a
    tiny stub hidden in the patch (keeps the wag interface).
  - Neck: pivot group at (0, .68, .27) with a tapered cylinder (r .042→.06, length .26) leaning slightly
    forward; head group at its top (0, .25, .07) containing: narrow skull (sphere r .062 scaled
    (.85, .9, 1.15)), tapering snout cylinder toward a dark nose, large dark side eyes (r .0145 at x ±.043),
    big ears (flattened cones, .11 long, angled up-out), cream throat patch.
  - Antlers (stag): short rough beams (~.17) angled up-back-out with two short tines each, dark brown —
    roe-buck antlers, not red-deer crown.
  - Coat: warmer red-brown (mDeer 0x8a6a48 → ~0x96684a); rump/throat cream, snout and antlers dark brown.
  - `anchor` = neck group, `eyeOff` ≈ (0, .26, .12) (neck-local eye position); `head` is now also returned.
- **Fox** (`makeFox`, ~16 meshes, today ~17):
  - Legs: longer (.27) and slimmer, dark (black stockings); body sphere r .125 scaled (.8, .85, 1.75) at
    y .33 → w .20 (today .28); cream chest/throat.
  - Head group at (0, .42, .19): smaller skull, long sharp conical snout with dark nose, cream cheeks, big
    triangular ears; `anchor` = head, `eyeOff` ≈ (0, .02, .06).
  - Tail: bushy — fat scaled sphere (l ~.37) plus white tip sphere in `tailG`, hanging down-back
    (rotation.x ≈ −.55) instead of the thin cone.
- **Animation** (`animLand`, interfaces `legs`/`tailG`/`neck`/`head` unchanged):
  - Deer graze: `neck.rotation.x` → ~2.1 with `head.rotation.x` counter-rotated ~−1.0, so the muzzle ends
    ~knee-high pointing down-forward (today: pitch .8 only nods the muzzle at withers height). Idle: small
    neck sway, head level.
  - Fox graze/sniff: `head.rotation.x` → ~1.1 (muzzle near the ground); sleep pose unchanged.
- Materials keep the shared `weatherize(...,'animal')` key, so snow cover and wetness still apply.

## Verification

- `node tools/world-check.mjs`, `floor-check.mjs`, `ground-check.mjs` (loads the real scene, so it exercises
  the modified module), `snow-check.mjs`, `room-check.mjs`, `dwell-check.mjs`, `vrmenu-check.mjs` all pass.
- Agent end to end (agreed with the user): serve `web/`, drive headless Chromium over the DevTools protocol
  (pattern of `tools/ground-check.mjs`), screenshot the deer herd and the fox from side and front by day,
  before/after; check the grazing pose and the riding view (camera at the new eye). Screenshots outside the
  repo. The user re-tests in the browser and in VR.

## Architecture

No architecture decision, no container/module/dependency change: local geometry and animation tuning inside
`animals.js`. No ADR, no `docs/architecture/` update.
