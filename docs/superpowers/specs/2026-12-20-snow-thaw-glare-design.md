# Snow thaws promptly (also while away) and glares less — design

Ticket: #30

## Intent

On the phone, in sunshine, the clearing looked overexposed and the grass almost white. Cause: lying snow
(`state.snowCover`) from an earlier snowfall. It thaws only in game time while the app is open and the clock runs
(~26 game hours for a full cover in clear weather), it is saved and restored unchanged however long the app was
closed, and snow in full sun (albedo .93 plus a +15 % sky-light boost) goes over the bloom threshold, so the whole
picture gets a milky veil. Present on `main` too, so it's not a regression from the yurt work.

## Goals

- In clear sunshine a full snow cover is gone after about 3–4 game hours (~1 min at 1 h / 20 s); nights still
  thaw slowly. The lake ice thaws over about twice the snow's time (instead of up to three game days) and still
  only after the snow on it is mostly gone.
- Time away counts: on resume, the real time since the save is replayed through the same thaw model.
- Snow in the sun no longer glares: darker snow tint, no extra sky light from snow.

## Non-goals

- No change to build-up while it snows, to rain thaw, to the walkable-ice rules, or to the mountain snow caps
  (baked terrain colour).
- No global change to bloom or exposure.

## Approaches

- Time away: **replay the elapsed time through `stepSnow`** (picked) vs. a fixed loss per real minute (simpler, but
  ignores weather and ice: two rules side by side).
- Glare: **darker snow tint + drop the sky-light boost** (picked) vs. lowering bloom/exposure when there's snow
  (changes the whole image, cabin and sky included).

## Design

- `snowpack.js`
  - `stepSnow` thaw rates: snow `.02 + rain*.3 + sun*.27` per game hour (was `sun*.04`); ice
    `.01 + rain*.25 + sun*.14` (was `sun*.05`).
  - New pure `thawAway(s, sec, w)`: `sec` real seconds away, `w` = the saved weather (`snow, rain, cloud`).
    Nothing while it snows (`w.snow > .5`) or for an invalid/negative `sec`. Otherwise game hours =
    `sec / 20` (default clock speed), capped at 200, stepped in 0.1 h chunks through `stepSnow` with an
    average sun of `.5 * (1 - cloud*.9)` (day/night mean of `sunIn`).
- `save.js` restore: after setting `snowCover`/`ice` from the save and before `setView` (findGround needs the
  ice), call `thawAway(state, (now - time.real) / 1000, cur)`.
- Snow tint `(.93,.95,1)` → about `(.78,.80,.84)` in `weatherize` (`materials.js`, grass, ground, roofs) and for the
  snow on the lake ice (`terrain.js`).
- `environment.js`: drop `state.snowCover*.15*day` from `hemi.intensity`.
- `tools/snow-check.mjs`: new clear-day timings (snow gone in 3–6 game h, ice gone ≤ 10 h after), checks for
  `thawAway` (snowing → unchanged, 2 h away in clear weather → nothing left, 1 min away → partial, bad input → unchanged).

## Verification

- `node tools/snow-check.mjs` and the other tools pass.
- Agent: browser at phone size, noon, clear, full cover — before/after screenshots (no milky veil, snow not blown
  out); resume with a save of full cover written 2 h ago → no snow. The user tests on their phone.

## Architecture

No architecture decision, no container/module change: local tuning of an existing model plus one function.
