# Road car kit: how to add a car

A car is ONE parameter file. All shapes, panels, lamps, wheels and the cabin come from numbers in it; what the file does not say comes from the base of its body type.

## The short way

1. Copy a file: `src/cars/<car id>.py` (id as in the game's `src/data/cars.ts`, for example `auvrel-mistral-trophee`). `design/cars/` holds starting files for all 74 cars, written from the drawings in `design/sheets/`. They have to be read and corrected by an artist; their first lines list what the kit cannot do yet.
2. Shape first, without Blender, about one minute on this Mac:
   `CAR=<id> ../.venv/bin/python tool/design.py preview/a.jpg side,front34,rear34,front,rear,chase 800 draw` (then `zebra` in place of `draw`).
   Repeat until size, stance, glasshouse and zebra stripes are right. Nothing later repairs a bad shape.
3. Try single trims (20 to 30 seconds, finds errors in numbers): `CAR=<id> ../.venv/bin/python tool/part.py 2 handles mirrors wipers badges exhausts spoiler bumpers strips gutter plates lips scoops`
4. Near version only, plain Python on the render machine, 3 to 5 minutes: `LOOSE=1 ./d.sh <id> near`, then look at it from any side, no Blender:
   `../.venv/bin/python tool/look.py out/car_<id>_near.pkl preview/m.png mat front34,rear34,lamp,tail,wheelf,diff 800`
   Modes: `mat` colours, `face` (magenta = you see the back of a surface: a hole or a wrong side), `zebra`, `clay`. Own camera: `x:y:z:tx:ty:tz:lens`. `hide=lamp0_cover` takes a part away.
5. Everything, one command: `./car.sh <id>` (or `./car.sh <id> quick` for small pictures). It builds near, middle and far, exports the three glb files with baked shade, makes all pictures and the pair in the real-time page, packs the car for the game and copies the pictures to `../shots/fleet/<id>_*`. Look at every picture.

Measured on the Mistral with the machine busy (load 30 to 70): shape test 1 to 2 minutes, near version alone 4 to 5, all three versions 7 to 12 (none of this needs the queue), then one turn in the queue of about 25 minutes for the full set (export under 2, about 1.7 per 1920x1080 picture, real-time pair under 1). `quick` takes about a third. The wait for the turn was 20 to 65 minutes. The packing step on the Mac takes seconds, plus the wait in `one.sh`.

Do not call Blender on the render machine by hand: `car.sh` and `j.sh` go through the shared lock (`~/apex-render/run.sh`).

## Space and units

Metres. `l` runs backwards from the front axle (nose negative), `w` from the middle outwards, `h` up from the road. Side outlines are `(l, h)`, front and rear outlines `(w, h)`, plan outlines `(l, w)`. A third number in an outline point is the radius of that corner. In parts and exports: x = left, y = l minus half the wheelbase, z = h. The driver sits on the left.

## The blocks of a parameter file

Everything is `CAR = dict(base='hatch', ...)`. Blocks are merged entry by entry over the base (`src/presets.py`, read it: it is the full list with working numbers). Lists replace the list of the base.

| Block | What it does |
|---|---|
| `name maker year colour wheelbase r arch floor middle` | `r` one tyre radius for the car, `arch` gap from tyre to arch (.025 to .030), `floor` height of the lower edge, `middle` l of the roof's middle |
| `plan crown line above below hollow haunch` | the flank: half width in plan, belly of the section, height of the widest line, fullness above, tuck below, muscle over the wheels |
| `deck crest crestw crestk topk` | bonnet and rear deck in the middle, height of the wing tops, softness of the shoulder |
| `nose tail noses tail_s nosebow tailbow cornerk tailcorner` | profile of both ends, their smoothing, bow in plan, roundness of the corners |
| `screen roof side tumble back` and `join` | the four faces of the glasshouse and the softness of its foot. `belt` = height where glass starts |
| `creases topcreases endcreases` | drawn edges on flank, bonnet, nose/tail: `line, depth, width, side (+1 or -1), r, fade` |
| `recess` | hollow bounded by half planes, for the plate or a sunken lamp band |
| `glass` | outlines of the side glass, `pillars`, border, `trim=('chrome', .010)` for a bright strip, `frame` colour on older cars |
| `arch_in` | the wheel opening is cut only further out than this, for low bonnets |
| `cut` | shut lines: `bonnet front_bumper rear_bumper doors lid flap cowl`. 4.2 mm gaps, rolled edges. `lid_from`: l where the lid's front edge lies, for cars whose lid reaches further forward than .24 m behind the rear axle (log says `EMPTY lid` when it is needed) |
| `clad` | other material on the skin: `(name, 'trim', (view, outline))` for sills, wheel arch bands, diffuser |
| `lamps tails openings` | (a sunk black band is an opening with `fill='panel'`, lamps and grilles inside it are listed as usual) use the sets below or write the lists by hand |
| `bumpers` | separate bars: `end, h, tall, deep, off, mat ('chrome' 'trim' 'paint'), angle, overriders=[w], strip=(mat, height), round` |
| `strips gutter rack scoops aerial` | side mouldings (`view='front'` draws bright lines on the nose or a painted post in front of a grille opening), rain gutter, roof rails, scoops and vents, aerial (`fin` or `whip`) |
| `handles` | `pull flap chrome flush`, positions `(l, h)` |
| `mirror` | `modern round square`, `at=(w, l, h)`, `size`, `foot_at=(l, h)` |
| `wipers` | placed by itself on the screen; `auto=False` to give `arms` by hand; `rear` |
| `spoiler` | `roof lip duck wing gt` |
| `lip skirt diffuser` | blades low on the body |
| `exhaust` | `at=[(w, h)]`, `round oval rect slant`, `size`; the hole in the bumper is cut by itself |
| `plates` | `front` and `rear` height, `size`. The game lays its own number on the holder |
| `badge` | invented mark on nose and tail, `letters=[(text, w, h, size)]` on the tail. Own node `badge` |
| `cabin_` | seat place, dash, steering wheel, `style` modern or old, `seats` sport, normal or bench, colours |
| `wheels` | `front rear` (width, rim radius, face), `style`, `brake`; `white=(a, b)` for a white wall |

Sets (`src/presets.py`):
- `lampset`: `slim round square wrap bar tri popup`. Twin round lamps: `lampset.round(...)+lampset.round(...)`.
- `tailset`: `slim round ring block bar tri`.
- `grilleset`: `mesh bars egg panel duct`.
- `wheelset`: `spokes` (count, single or twin, dish, twist, foot, cap `cap nut spinner`), `steel` (cap `dome flat full`), `wire`, `disc`.

Never draw a real maker's badge, grille outline or lamp signature.

## Materials

Names the packer knows: `paint glass lens redglass smoke gloss trim carbon mesh radiator rubber rim lamp tail`, and the palettes `metal detail interior` (`src/mats.py`, `PAL`). Palettes only grow at the end, never change their order. There are no pictures on the car except the tyre and the mesh of a grille, so `colour` is only the first coat and the game can paint the car as it likes.

## Limits per car

Near at most 110,000 triangles, middle about 25,000, far about 5,000 (`d.sh` prints them). Too many: fewer `cells`, smaller lamp units, `KIT` in `src/build.py`. `DROP` there lists what middle and far leave out.

## Check before you hand over

- `look.py ... face`: no magenta except slits a few pixels wide.
- Zebra: stripes run on across the shut lines, no islands on flat panels.
- Arch gap even all round, tyre does not touch, wheel face 5 to 15 mm inside the wing.
- Lamp close: housing, reflector or projector and cover can be told apart.
- Chase view: the car can be recognised by its tail.
- Middle and far beside near: same outline, same dark and light areas.
- `out/pack_<id>.log`: sizes, driver's eye above the bonnet (`skull` against `hood`), `head`, `tail`, `pipe`.

## Packing

`pack/make.py` writes `pack/packFleet.ts` out of the game's own `scripts/packCars.ts`. Its replacements are the exact list of changes the game's packer needs: longer palettes, `redglass` and `smoke` covers, group `driver` (marks for helmet and hands), group `badge` by node name, plate position, lean and size from `facts.plates`. Run `make.py` again when the game's packer changes; it stops with "not found" if a passage it needs has gone.

## Files

`form.py` the shape, `skin.py` the mesh on it, `panels.py` cuts, `body.py` panels and glass, `openings.py` lamps and grilles, `trims.py` everything that stands on the skin, `wheels.py`, `interior.py`, `under.py`, `mats.py`, `build.py`, `export.py` and `scene.py` (Blender), `rt/` the real-time page. A new kind of part goes into `trims.py` or `openings.py` as a function driven by numbers, never into a car file.

## Things that went wrong once

- `EMPTY <panel>` in the log: the outline misses the body, or lies outside the end its view is valid for. For the lid use `lid_from`.
- Lamps, grilles and fog lamps whose middle lies inside an opening with `fill='panel'` (the black band of the eighties) are cut out of that panel and start at its depth. List the panel first.
- Shut lines are dark because the wall of each gap is its own part (`*_gap`, material `soot`). Wheel arches and the rims of lamp holes stay in body colour.
- A tail that sweeps up behind the wheels: floor and wheel wells follow the lower edge by themselves. Look at it with `look.py ... face 1.6:3.4:.5:.2:1.1:.35:50`.
- The far version has no shut lines and averaged normals: check its silhouette and its light and dark areas against the near one, not its details.
- `src/cars/try-*.py` are test cars only (two copied from `design/cars/`, two that mix families no other car uses yet). They are not in the game's list.
