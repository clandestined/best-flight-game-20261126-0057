[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/clandestined/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/clandestined/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Built for the [make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261126-0057) ($500 in USDC).

# Kestrel Run — Meridian Valley

A bush-plane flight game in a desktop browser, built on three.js 0.187.0 from
static files — no build step, no network. You fly the Kestrel K-4, a little
cream-and-vermilion bush plane, out of Meridian Field and down a river valley
past a lake, a village and five wind turbines, under a sky that turns amber
toward dusk.

**The flying.** Keyboard and mouse. Throttle with Shift / Ctrl, pitch with
W / S or the arrow keys, roll with A / D, hold the mouse to steer. The
flight model is arcade but honest: speed chases the throttle, banking turns
the heading, below stall speed the wing quits and the plane sinks, and
flaps down lowers the stall speed so a slow approach stays flyable. Gear (G),
flaps (F) and wheel brake (B) are yours to manage, and the fuel gauge is
real — burn it all and the engine quits.

**The missions.** Three, picked with 1 / 2 / 3, each with its own goal and
scoring:

- **Ring Run** — thread 8 glowing rings down the valley, 500 points a ring
  plus a time bonus for finishing fast.
- **Supply Drop** — drop crates on three zones (Tarnwick Farm, Lakeside Hut,
  South Meadow). A crate keeps the plane's forward speed when it leaves, so
  you lead the target; points scale with how close to the centre it lands.
- **Landing** — bring the Kestrel back onto Meridian Field. Points for a
  gentle sink rate and for touching down on the centreline; a hard landing
  costs airframe damage, a fast or steep one is a crash.

**The world.** Meridian Valley is one seeded, hand-tuned valley: a curving
river, a lake basin, rim mountains, ~650 pine trees, a 12-cottage village,
wind turbines with turning blades, a windsock, and a 340 m strip with
centreline dashes and threshold bars. The terrain height function is shared
between the mesh and the physics, so what you see is what you can hit.

**The instruments.** A lit HUD: speed in knots, altitude in feet, heading
with a compass tape, an attitude ball, vertical speed, fuel and throttle
bars, gear and flap lights, score and time, and an objective arrow with
distance. Warnings call out STALL, LOW FUEL, PULL UP and HEAVY DAMAGE.
Engine drone, wind, and ring/drop/touchdown chimes are synthesised live with
WebAudio — no audio files.

**Cameras.** Chase view (C toggles to the cockpit, where the panel and the
nose are in frame). P pauses, R resets and flies again, Enter starts.

## Run it

Serve `game/` from any static server — `node serve.ts`, then open
http://localhost:8080 — or open `game/index.html` directly from disk.
`?shot=start|play|land|end` loads one of the composed screenshot poses;
`?lowfx=1` drops shadows for low-end machines.

## Layout

- `main.ts` — the submission program: copies `game/` and `screenshots/`
  to /output and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page, HUD DOM and menu.
- `game/src/main.js` — renderer, cameras, game loop and state machine.
- `game/src/aircraft.js` — the Kestrel model and the flight model.
- `game/src/terrain.js` — valley, lake, runway, village, trees, turbines.
- `game/src/rings.js` — missions, rings, drop zones, crates, scoring.
- `game/src/hud.js` — instruments and warnings.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine, wind and chimes.
- `game/src/sky.js` — sky dome, sun and clouds.
- `game/src/rng.js` — seeded random and noise.
- `game/src/shots.js` — the composed screenshot poses.
- `game/vendor/three/` — three.js 0.187.0, vendored.
- `screenshots/` — four renders of the game's own code.

## Licence

MIT — see `LICENSE`.
