# People at the track

These scripts make the spectators, marshals, pit crew and driver in `public/people` with Blender 5.3.1. Sources and licences (all CC0) are in [public/people/CREDITS.txt](../../public/people/CREDITS.txt).

`finish.sh` runs the whole bake on a second Linux machine and puts the result into the game. That machine needs:

- Blender in `~/apex-render/blender`
- these scripts in `~/apex-render/people/src` (copied by `finish.sh`), and empty folders `out` and `work` beside it
- the add-on MPFB 2.0.18, installed with `BLENDER_USER_RESOURCES=~/apex-render/people/cfg`
- the packs named in CREDITS.txt, unpacked in `~/apex-render/people/dl`

`finish.sh` has not been run from start to end yet. What comes next is in [ROADMAP.md](https://github.com/dieteradant/apex-circuit/blob/main/ROADMAP.md).
