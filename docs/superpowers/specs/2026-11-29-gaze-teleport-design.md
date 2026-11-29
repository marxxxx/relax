# Gaze-dwell teleport in VR — design (short)

**Why:** The Cardboard button doesn't fire reliably, so teleporting by tap fails. Looking at a spot long enough should teleport there instead.

**Goal:** In VR, looking at walkable ground fills the target ring. When it is full, the player teleports there. Looking somewhere else resets the countdown.

**Non-goals:** Viewpoint switching (look ahead/up + tap → next place) stays tap-only; that is option A, chosen by the user. No change outside VR (desktop/mobile walking).

**Anti-goals:** Accidental chain teleports (landing while still looking at the ground and immediately jumping again). A ring that fills while the gaze drifts over far ground with head jitter.

## Behaviour (agreed)
- The dwell time is **1.5 s**. The ring fills clockwise as a bright arc over the existing ring. When full, the player teleports with the existing fade.
- The countdown resets when the gaze direction leaves a cone of **≈4°** around the direction where the countdown started. It also resets when the aim stops being walkable ground (red ring or sky/far).
- A red ring (not walkable) never fills.
- **After a landing:** the next countdown starts only once the gaze has moved by more than the reset angle at least once.
- **Tap:** still teleports immediately (and still switches viewpoint when not aiming at ground).
- Entry hint: `Boden anschauen: Ring füllt sich → Sprung` / `Geradeaus schauen + tippen: nächster Ort`.

## Approaches (decided by Claude; the user handed over the how)
- **Fill display:** a second ring mesh over the existing one with a small `ShaderMaterial`. A `uP` uniform (0…1) draws the arc up to the progress (atan2 on the ring's UV/position). **Chosen**, because only one uniform changes per frame. Rejected: rebuilding a `RingGeometry` with `thetaLength=progress` every frame, which allocates geometry per frame on phones.
- **Reset criterion:** the angle between gaze directions (**chosen**: jitter-independent at any distance). Rejected: the distance between hit points, which is too strict far away and too loose close up.
- **Testability:** the countdown is a small pure state machine in its own module (`web/js/dwell.js`, no THREE, no DOM), tested by a Node script under `tools/`, like `world-check.mjs`. `xr.js` wires it to `gaze()`, the ring and `go()`.

## Constraints
- three 0.187, built-in path in VR (custom ShaderMaterial: `fog:false`, `toneMapped:false`, `depthTest:false`, like the existing HUD meshes, renderOrder above the ring).
- Branch `21_gaze_teleport` on top of `20_three_update` (PR #23).
- New module → add a modulepreload in `index.html`; no `rnd()` calls, no import-order change.
- Dense code style, German UI text.

## Left to the builder
The exact arc look (width, colour, a short flash on completion), the shader details, and how the "moved once after landing" state is stored.
