# Car bodies made in Blender

Everything here is script; no model was drawn by hand or downloaded.

| Folder | What it is |
|---|---|
| `hero4` | The two race cars (`ostra`, `coupe`), fourth version. `hero4/REVIEW-round3.txt` lists the faults it has to cure. |
| `fleet` | Road car kit: one file of numbers per car. Start with [fleet/HOWTO.md](fleet/HOWTO.md). |
| `fleet/design` | Drawings, sizes and starting numbers for all 74 cars. `PLAN.txt` is the order to build them in. |
| `models` | The full-size models, before packing: near, middle and far version of the two race cars (`race-cars`) and the hatchback (`hatchback`). |
| `machine` | Scripts for the machine that renders. |

What comes next is in [ROADMAP.md](https://github.com/dieteradant/apex-circuit/blob/main/ROADMAP.md).

## Setting up

The scripts expect a Mac or Linux computer for the light work and a second Linux machine with Blender, reached by ssh, for the heavy work.

1. Python with numpy and Pillow in `blender/.venv`:
   `python3 -m venv blender/.venv && blender/.venv/bin/pip install numpy pillow`
2. `export APEX_WORK=<full path of this folder>` (the path must not contain spaces)
3. `export APEX_HOST=<ssh name of the render machine>`
4. On the render machine: Blender 5.3.1 in `~/apex-render/blender`, Node in `~/.local/opt/node`, Chromium in `~/apex-render/chromium`, and the four files of `machine` in `~/apex-render`. Create `~/apex-render/hero/r4` and `~/apex-render/fleet`.
5. Three skies from [Poly Haven](https://polyhaven.com) (CC0), only for the Blender pictures: `kloofendal_48d_partly_cloudy_puresky`, `table_mountain_2_puresky`, `wasteland_clouds_puresky`, in `~/apex-render/assets/dl`.
6. Lettering comes from Montserrat ExtraBold (SIL Open Font License), already turned into outlines in `glyphs.npz`.

The paths were made general when the project was published. The scripts have not been run again since, so expect a wrong path here and there.

## Race cars

`hero4/all.sh ostra+coupe` builds both cars, tests the meshes, bakes the sheets and packs them. The packer `scripts/packHero.ts` writes `public/cars/<kind>.glb` and its three sheets.

To pack again without building: put the files of `models/race-cars` and the sheets `public/cars/*_mask.webp`, `*_normal.webp` and `*_surface.webp` in one new folder and run `node_modules/.bin/tsx scripts/packHero.ts <that folder> ostra coupe`. This was tried and gives exactly the files in `public/cars`.

## Road cars

`fleet/car.sh <car id>` does everything for one car. The hatchback is ready as `fleet/auvrel-mistral-trophee.glb`. To try it, copy it to `public/cars` and add its line to `CAR_FILES`.
