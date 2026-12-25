# Apex Circuit

A sim-style "collect, tune and race" car game for desktop browsers. TypeScript, Three.js, Vite. Tracks, textures, sounds and most car bodies are generated in code; the only assets are the modelled car bodies in `public/cars`.

![Race at noon](docs/race-day.jpg)

The game is playable and still being worked on. [ROADMAP.md](ROADMAP.md) says what is done and what comes next. Two branches hold unfinished work: `blender-cars` (car bodies made in Blender by script, and the scripts) and `trackside-people` (spectators, marshals and pit crew).

## Run it

```bash
npm install
npm run dev        # play at the address it prints
npm test           # rules, economy, saves, physics and full races, without a browser
npm run build      # production files in dist/
```

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer, throttle, brake | Arrow keys or W A S D | Left stick, right trigger, left trigger |
| Handbrake | Space | A |
| Shift (manual) | E up, Q down | Right and left shoulder |
| Camera, look back, reset, pause | C, B, R, Esc | Y, press right stick, View, Menu |

In split screen player 1 has W A S D or the first gamepad, player 2 the arrow keys or the second gamepad.

## How it is put together

| Folder | What it does |
|---|---|
| `src/data` | Cars, makers, tracks, events, licences, upgrades. Plain data. |
| `src/physics` | 120 Hz vehicle model: suspension, load transfer, simplified Pacejka tyres, engine, gearbox, differentials, aero, car contact. |
| `src/track` | Turns a list of points into road surface, camber, kerbs, run-off, barriers, pit lane and racing line. |
| `src/ai` | Speed profile from the car's own grip and power, and the driver that follows it. Same controls and physics as the player. |
| `src/race` | Session rules, results, replay, ghosts, and the on-screen race. |
| `src/render` | Everything Three.js. |
| `src/audio` | Synthesised engines, tyres, wind, rain, contact. |
| `src/save` | Profile, prize money, import and export. |
| `src/ui` | HUD, menus, keyboard and gamepad focus. |

Physics, track, AI, race rules and saving never import the renderer, so the tests and the scripts run the real game without a browser.

**Add a car:** add one entry to `src/data/cars.ts`. The model, sound, rating, dealer listing and rival fields all follow from it. `npm test` checks the numbers make sense.

**Add a track:** add one entry to `src/data/tracks.ts`. The reverse version comes free.

**Give a car a modelled body:** add one line to `CAR_FILES` in `src/render/carFile.ts` (car id and file). The body is scaled to the length, width, height, wheelbase and tyre size in `src/data/cars.ts`, so physics, wheels and shadow agree. While the file is missing, or if it is broken, the car keeps its body by formula. `sight` in the same line presses a high bonnet and wings down in the cockpit view only: from the driver's eye they then stay below that slope. The files are made with `node_modules/.bin/tsx scripts/packCars.ts <folder with the modeller's .glb files> [kind]`, which reads `<kind>_near.glb`, `_mid` and `_far` (it makes missing ones itself), joins each into one mesh, takes numbers and sponsors apart from the body (only race cars wear them) and writes `public/cars/<kind>.glb`. `?file=0`, `1` or `all` on the development pages shows bodies by formula, the game as it is, or a modelled body on every car.

**After changing how rivals drive:** run `scripts/contacts.sh`, which counts the touches between cars in 12-car races on all 16 layouts.

**After changing pit stops, tyre wear or the pit lane:** run `scripts/pits.sh`, which calls whole fields in for tyres on all 16 layouts. Rivals decide when to stop in `src/ai/strategy.ts`; how fast an event eats tyres is its `wear` in `src/data/career.ts`.

**After changing anything near the driving:** run `node_modules/.bin/tsx scripts/solo.ts`. It drives single cars on every track and prints one checksum; the expected one is in [ROADMAP.md](ROADMAP.md).

**After changing physics:** rerun `scripts/licences.ts`, which measures the 20 medal times with the game's own AI, and `scripts/fleet.ts`, which laps every car.

## Development pages

With the dev server running: `/dev/cars.html` (every body), `/dev/tracks.html` (every map), and `/dev/race.html?ai&n=11&t=redstone` (a race without the menus).

## Pictures of the unfinished branches

| | |
|---|---|
| ![Race car from the front](docs/blender-car-front.jpg) `blender-cars`: race car in the game | ![Race car from behind](docs/blender-car-chase.jpg) `blender-cars`: the second car, chase view |
| ![Hatchback](docs/blender-hatchback.jpg) `blender-cars`: hatchback, Blender picture | ![Start line](docs/people-start.jpg) `trackside-people`: start line |

## Licence

No licence has been chosen yet, so all rights are reserved for now. The npm packages keep their own licences.
