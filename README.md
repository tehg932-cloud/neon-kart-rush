# Neon Kart Rush

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/tehg932-cloud/neon-kart-rush/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/tehg932-cloud/neon-kart-rush/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A 3D arcade kart racer built for the make.fun bounty
["Make the best kart racer game"](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Five karts, three laps, one neon sunset circuit. You start 5th on the grid
behind Vex, Mira, Koda and Zara — grab a floating **? item box**, fight your
way through the pack, and cross the checkered gantry first.

## The race

- **Circuit** — a ~1 km closed spline with a hairpin, sweepers and S-curves:
  dark asphalt with cyan/magenta neon edge lines, red-white kerbs, tire
  stacks on the fast bends, lamp posts, pine trees, a neon skyline and
  snow-capped mountains under a gradient sunset.
- **Karts** — fully procedural low-poly karts with open wheels, drivers in
  glossy helmets, rear wings, twin exhausts and number plates. Body lean,
  drift yaw with tire smoke, boost flames and an FOV kick sell the speed.
- **Items** — rows of glowing ? boxes respawn every 6 seconds. What you get
  depends on your position: leaders draw defence, trailers draw speed.
  - 🔥 **Turbo** — 2.5 s of boost with blue-orange exhaust flames
  - 🛡️ **Shield** — a 6 s bubble that absorbs one peel or rocket
  - 🍌 **Banana Peel** — dropped behind you; whoever hits it spins out
  - 🚀 **Rocket** — homes toward the nearest kart ahead and spins it out
  - Rival AI racers pick up and use items too, dodge peels, and overtake.
- **Race structure** — 3-2-1-GO countdown with gantry start lights, live
  position (1st–5th), big LAP counter, race clock, best lap, speedometer,
  live standings strip, track minimap with kart dots, final-lap callouts and
  a results table with finishing and best-lap times.
- **Difficulty** — Easy / Medium / Hard change AI top speed, acceleration,
  rubber-banding and item aggression. Winnable from 5th on Easy and Medium
  with good item play.
- **Sound** — synthesized WebAudio: engine hum that follows your speed,
  pickup chimes, boost whoosh, spin-out warble, countdown beeps and a
  finish jingle. No audio files.
- **Offline** — zero network requests. Three.js is vendored; everything
  else (track, karts, textures, sounds) is generated in code.

## Controls

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Accelerate | `W` / `↑` | — |
| Brake / reverse | `S` / `↓` | — |
| Steer | `A` `D` / `←` `→` | — |
| Use item | `E` / `Shift` / `Space` | click the item slot |
| Pause | `P` | — |
| Restart race | `R` | Race Again button |
| Mute | `M` | Sound button |
| Difficulty + start | — | menu buttons |

Off-track grass slows you down, hard steering at speed scrubs a little
pace but looks great, and bumping a rival shoves both karts sideways.

## Run it

```sh
node serve.ts          # http://localhost:8080/
node main.ts           # build the make.fun entry into out/ (dossier.json)
```

`game/` is the complete static game (`index.html` + `src/*.js` modules:
track, kart, items, HUD, input, audio, config). Screenshot hooks for the
entry images live at `?shot=grid|items|action|finish`.

---

Built for [make.fun](https://make.fun/?ref=nedj4qgd) — play, build and earn.
