# Roadmap

State on 25 December 2026. The goal is a game that looks like a modern big-budget racer and still runs at 60 pictures a second on a mid-range laptop.

## Where it stands

| Part | Branch | State |
|---|---|---|
| Game: driving, career, 74 cars, 8 tracks in both directions, split screen, replay | `main` | Playable. Type check, 208 tests and the build pass. |
| Surroundings, weather, light | `main` | Fourteen picture rounds done. An independent reviewer gave round 13 a 7.9 for stills, 7.6 in motion and 8.2 with the cars left out. Round 14 (noon light, motion blur, lens blur) has not been reviewed. |
| Car bodies made in Blender | `blender-cars` | Two race cars load in the game: the Norrvik Vidar and the Torvani Imperatrice. Their third version scored 7.0; 8 is the pass mark. The fourth version is in the branch, looks clearly better and has not been reviewed. 209 tests pass. |
| Road car kit, designs for all 74 cars | `blender-cars`, folder `blender/fleet` | The hatchback is built and packed but not reviewed and not in the game. All others exist as drawings and starting numbers. |
| People at the track | `trackside-people` | 20 people and a driver work in the game. Not reviewed. 210 tests pass. |

On `main` every car still has its older body, drawn by formula. That is the main reason the game does not look like a big-budget racer yet.

## 1. Get the two race cars approved and into `main`

1. Review the fourth version inside the running game, mostly in the chase view. Pass: 8 or more, both overall and in the game. Check these faults of the third version one by one:
   - jagged slits on both sides of the bonnet
   - ragged tail edges and lettering in the chase view
   - black, unreadable area under the tail; tow hook and diffuser stay in the same place
   - angular brake calipers, rims and mirrors
   - simple cabin and driver
   - panel gaps that vanish on light paint
   - dark headlamps
   - the two cars look too alike from behind
2. Check that the coupe's old name is gone everywhere. It was too close to a real car; the new one is Torvani Sarvento.
3. Measure 12 cars again with the new detail sheets. One earlier reading at Hoshino Bay, high quality, at night, was 17.4 ms; other runs there gave 11.7 ms. Find out which is right.
4. Measure the showroom, which now draws the car several times per picture to keep thin gaps solid.
5. Look at what nobody has checked yet: exhaust flames, ghost car, replay cameras, and the change between near, middle and far while driving.
6. Merge `blender-cars`.

## 2. Small faults in the car code

Do these after step 1, because they touch the same files.

- [ ] `wheels.ts`, `carModel.ts`: wheels cast no shadow, so a sunlit spot shows under the car at noon. One plain disc per wheel is enough; the full wheels cost too much.
- [ ] `carEffects.ts`: flying grass is too bright green. Use `setRGB(0.075*b, 0.095*b, 0.035*b)`.
- [ ] `carEffects.ts`: on low quality the lamp glare of several oncoming cars adds up to a white bar. Limit it.
- [ ] `lightMirror.ts`: reflections on the bonnet jump every third picture. Give each side of the cube its own position.
- [ ] Check the brown flap under the right exhaust in low sun on the new bodies.

## 3. Finish the road car kit

1. Correct the hatchback (`auvrel-mistral-trophee`): the body is a little too long and low and reads as an estate.
2. Build the sixties sports car (`auvrel-cigale-1600`). It was planned and not started.
3. Compare the fix for rounded noses in `blender/fleet/design/KIT-NOTES.txt` with `nosef()` in `form.py`. The kit now has a different correction in that place.
4. Close the holes in the undersides of the test cars `try-finch` and `try-kompakt`.
5. Add the missing parts in `blender/fleet/design/PARTS-MISSING.txt`, most needed first: painted bar in front of a grille (22 cars), crease on the nose (19), box flares (18), light line across the car (17), lamps in a sunk black band (15).
6. Review both cars. Pass: 7.5 each.

## 4. Build the other bodies

74 cars share 51 bodies; 10 of those are derived from another body. The order, sizes and "must hit" points are in `blender/fleet/design/PLAN.txt`, which also lists merges down to 36 bodies if 51 is too much.

- [ ] Wave 1: saloons, fastbacks, hatchbacks. Most of every starting grid.
- [ ] Wave 2: coupes, muscle cars, small cars, estates.
- [ ] Wave 3: mid-engined and open cars. The kit first needs an open cockpit, an engine lid and a low bonnet.
- [ ] Wave 4: race cars and prototypes, after their road cars.

For each group: build, look at every picture, review, pack, add one line per car to `CAR_FILES` in `src/render/carFile.ts`, then run the tests.

Limits per car: near 110,000 triangles (race cars 120,000), middle about 25,000, far about 5,000 to 7,000, about 1.2 to 3 MB.

## 5. People at the track

1. Run `scripts/people/finish.sh`. It bakes everyone again with the last corrections (closed lips, a torn shoulder, better gloves). It has never been run from start to end.
2. Check the second marshal, who was hidden behind the sign of the marshal post. The last change there was not looked at.
3. Redraw the flat figures behind windows and in garages; they still look like dolls next to the new people.
4. Look at the city track, split screen and replays with the new people. Measure loading time and frame time.
5. Review, then merge `trackside-people`. Together with `blender-cars` this gives conflicts in `dev/race.ts`, `src/render/carDriver.ts` and `src/render/loadAhead.ts`. In the last two, keep both sides: cars and people are each loaded ahead.

## 6. Surroundings

- [ ] Review round 14 and measure it. The cloud shadows run on every lit pixel at noon; set the 0.72 strength in `raceView.ts` to 0 to compare.
- [ ] Watch the cloud shadows and the heat shimmer in motion; only stills were checked.
- [ ] City track: distant detail shimmers and office fronts are plain.
- [ ] Redstone: colour bands on the far hills are faint, sand looks like brush strokes at speed.
- [ ] Replay: a lamp close to the lens is still a plain bright ring.
- [ ] Low quality in rain: red lamp reflections begin a little behind the car.
- [ ] Rain at speed: a few hard dark pixels at the edges of pines.

## 7. Before calling it finished

- [ ] Frame time of picture rounds 9 to 14 against round 8, still and moving. This comparison was prepared and never ran.
- [ ] Limits on a Quadro P4000 at 1920 x 1080 with 12 cars: middle value under 16.7 ms, high quality in rain under 15 ms.
- [ ] A test on a real mid-range laptop. It has never been done.
- [ ] Split screen and low quality with the new cars: frame time.
- [ ] Loading time and memory with all car files.
- [ ] Every car driven, every track finished by the computer drivers, save and continue after reload, no errors in the console.
- [ ] `node_modules/.bin/tsx scripts/solo.ts` still prints `322422 2df30405acdf29cd6fd9daf600b101754779dec8`. Any other result means the driving changed.
- [ ] Try a gamepad and browsers other than Chrome.
- [ ] Choose a licence for the code.

## Rules that hold for all of this

- Original brands, cars, names, tracks and logos only.
- Everything is made here by script. Outside parts must be free to use (CC0) and listed with their source.
- Driving, computer drivers and race rules never import the renderer.
- The game stays playable after every step, and a missing or broken car file falls back to the drawn body.
