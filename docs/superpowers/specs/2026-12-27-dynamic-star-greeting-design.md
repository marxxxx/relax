# Dynamic star greeting via a magic stone

**Date:** 2026-12-27
**Ticket:** #44
**Branch:** `44_dynamic_star_greeting` (cut from `42_star_greeting` HEAD; the PR contains the greeting plus this extension together)

## Intent

Replace the hardcoded "Frohe Weihnachten / Elias" greeting with a player-driven one: a magic stone by the lake offers to create a star greeting from entered text, and the stars spell that text at night. Fresh start: no greeting at all.

## Goals

- A magic obelisk on the lake shore toward the clearing: a tall dark tapered monolith with a glowing, mysterious `sternengruss` inscription, a crown crystal and deterministic twinkling/rising star particles so it is easy to find. Walking up to it (first-person, on foot, not in VR) within 2.5 m opens a German pop-up once; it re-arms after you walk away.
- The pop-up asks whether to create a star greeting: one-line text field (max 24 chars, trimmed) + Ja/Nein. With an existing greeting the field is pre-filled and a Löschen button removes it.
- On Ja with non-empty text the stars spell the text at night — immediately if it is night, otherwise at the next nightfall; at dawn they drift out as today. One auto-fit line in the same sky direction as today; no special big star.
- The text persists in the savegame (localStorage), is restored on reload, and "Neu beginnen" clears it.
- Fresh start (no save): no greeting and no greeting shooting stars.
- The agent tests the flow end to end in the running app (Playwright, screenshots outside the repo).

## Non-goals

- No VR interaction at the stone (a DOM pop-up is not visible in a headset, VR text entry is not feasible); in VR nothing happens at the stone.
- No sound, no multiple greetings, no scheduling, no profanity filter.
- Regular stars, moon and aurora stay unchanged; the greeting never shows in daytime.

## Constraints

- No build step; plain ES modules; imports in the form `from './x.js'` (single quotes) so the Pages cache-busting keeps working; a new module goes into `index.html` modulepreloads.
- New and edited modules use no `rnd()` — the seeded world layout must not reshuffle.
- German UI text; dense, compact code style; keep `isMobile` reductions in mind.
- The stone is marked `onGround` (so `tools/ground-check.mjs` covers it) and gets a collision circle.

## Approaches

1. **DOM pop-up + new `stone.js` module (chosen)** — matches the existing panel/toast UI pattern, smallest diff, easy to test end to end. Trade-off: not usable in VR (accepted by the user).
2. **In-world canvas panel** (`vrmenu.js` style) — would also display in VR later, but text entry there stays unsolved; hand-rolled text field (caret, key events, IME), more code, worse desktop UX.
3. **Browser `prompt()`** — blocks the render loop, unstyled, no re-edit/delete flow. Rejected.

## Design (agreed decisions + builder's calls)

- `web/js/stone.js` (new, no `rnd()`): builds the obelisk (~3.9 m including its pyramid tip) at a fixed walkable shore spot — a broad plinth, tapered dark shaft, pyramidion, glowing canvas inscription `sternengruss` on the clearing-facing side, a crown crystal/halo and deterministic star particles animated by `updateStone(dt)`. The shaft and plinth use `onGround(...,'base',...)`, and a 1.2 m `CIRCLES` collider covers the plinth; exports `STONE` and `updateStone(dt)`.
- `updateStone(dt)`: active only when `state.mode==='fp' && !state.xr && !state.rider`. Within 2.5 m of the stone, pop-up closed, not yet triggered since entering the radius → open the pop-up (pre-filled when `state.greet` is set); re-arm when the distance grows past ~3.5 m. While open, `state.uiOpen` suspends walking and look-drag input (`controls.js` checks the flag); Esc or Nein closes it.
- Pop-up markup in `index.html`, styles in `css/style.css`, logic in `stone.js`; German copy (final wording is a builder's call). The input value is always assigned via `.value`, never `innerHTML`.
- `stargreet.js`: the one-time canvas-sampling build becomes `buildGreeting(text)`, which refills the existing geometry attributes; `setGreeting(text)` writes `state.greet` and rebuilds (empty text → zero points, hidden). Single line: the font is auto-scaled down to fit the previous maximum width and capped at today's `F1`, so short text stays modest; vertically centred on today's line-1 position. Point kinds: text stars + shooting stars only (the two-line split, the golden second line and the i-dot big star are removed). Shooting stars stay tied to `uForm`, so they only appear while a greeting is formed. All animation (spiral fly-in, twinkle, flashes, glitter wave, breathing) is unchanged. Every `setGreeting` resets `uForm` to 0 so a changed text flies in again; on Löschen the stars drift out (uForm decays) instead of popping.
- `state.js`: `greet:''` added to `state`.
- `save.js`: `greet:state.greet` in `writeSave`; restored on read (missing or empty → no greeting); the reset button already clears the whole key.
- `main.js`: import `stone.js` right after `stargreet.js` (no `rnd()`, after its dependencies); `updateStone(dt)` in `tick` after `updateCamera`; step weights re-balanced to keep the sum at 100 (builder's call).
- `index.html`: pop-up markup + `<link rel="modulepreload" href="js/stone.js">` in alphabetical position.
- `AGENTS.md`: extend the "Star greeting" section — dynamic text via the magic stone (`stone.js`), persisted in the savegame.
- E2E: the stone's coordinates are fixed constants; the test teleports `__lichtung.player` next to the stone, sets `__lichtung.state.hour` to night, and drives the pop-up with Playwright.

## Left to the builder (plan level)

- Exact stone coordinates: walkable, outside the lake's block radius, clear of rocks and paths; verified with `ground-check`/`floor-check`.
- Final German pop-up copy and CSS details.
- Auto-fit formula details; the `main.js` weight re-balance.
