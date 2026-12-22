# Build log — Neon Kart Rush

Entry for make.fun "Make the best kart racer game"
(`best-kart-racer-game-20261222-1600`), built 2026-12-22/23 (WITA).

## Decisions

- **Track-space physics** (`s` along a closed Catmull-Rom spline + lateral
  offset) instead of free rigid-body driving: stable at any frame rate,
  exact lap/position maths, and AI that brakes for curvature ahead.
  Simulation sub-steps at ≤33 ms so slow frames still run in real time.
- **Everything procedural**: circuit ribbon with canvas-texture asphalt and
  neon edge lines, kerbs, gantry with banner + start lights, grid slots,
  instanced trees/lamp posts/tire stacks/clouds, mountains, skyline,
  five distinct karts with drivers, item boxes/peels/rockets, and a
  WebAudio synth (engine, items, countdown, jingle). Only Three.js is
  vendored (`game/vendor/three.module.min.js` + its `three.core.min.js`).
- **Position-weighted item rolls**: leaders mostly draw Shield/Peel,
  trailers Turbo/Rocket, so races stay contestable from 5th.
- **Screenshot hooks** `?shot=grid|items|action|finish` stage deterministic
  scenes (grid + menu, item row with Rocket in the slot, lap-2 turbo boost
  past a shielded rival, finish-line results) with autopilot so the four
  entry images are real renders of the shipped game.
- **Performance pass** after headless profiling (~1 fps in software
  rendering): scenery moved to `InstancedMesh`, wheel spokes and item-box
  edge lines removed, `backdrop-filter` dropped, shadow map 1024,
  pixel ratio capped at 1.5.

## Features shipped

3 laps vs 4 AI rivals (Vex, Mira, Koda, Zara) with corner braking,
rubber-banding, lane choice, peel dodging and item use; countdown with
gantry lights; Turbo / Shield / Banana Peel / Rocket with spin-outs;
drift smoke, boost flames + FOV kick, confetti; HUD with LAP counter,
position, standings, minimap, speedometer, item slot (clickable);
Easy/Medium/Hard; pause `P`, restart `R`, mute `M`; fully offline.

## Playtest (Playwright, headless Chromium)

Automated run against `node serve.ts`: menu → Easy → START click →
countdown → racing; throttle accelerates past 12 m/s; `D`/`A` move the
kart laterally both ways; `E` fires a Turbo (boost active, slot empties);
`P` pauses and resumes; driving through a ? box on the `shot=items`
setup grants an item; zero console/page errors; zero external requests.
Track length measured 1009 m. All checks pass (see final run in repo
history / session report).

## Known limits

- Software-rendered headless Chromium runs at a few fps; on any real GPU
  the scene is light (instanced scenery, one 1024 shadow map).
- AI uses items on a timer rather than tactically; rockets home gently
  instead of full lock-on.
