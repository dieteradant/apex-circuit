#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# zbuild.sh car... : light build (plain Python, one thread, lowest priority, no Blender) of these blocks in a folder of its own on the render machine, with the kit copy in design/kit2
S=$APEX_WORK/fleet/design/kit2; R=apex-render/fleet/design_try; ssh -o BatchMode=yes $APEX_HOST "mkdir -p ~/$R/out"; rsync -a --exclude __pycache__ $S/src/ $APEX_HOST:$R/src/
for c in "$@"; do ssh -o BatchMode=yes $APEX_HOST "cd ~/$R; CAR=$c OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 timeout 900 nice -n 19 ~/apex-render/blender/blender-5.3.1-linux-x64/5.3/python/bin/python3.13 -u src/build.py near > out/build_$c.log 2>&1; grep 'EMPTY\|Error\|TRIANGLES\|seconds\|NAN' out/build_$c.log | cut -c1-200"; rsync -a $APEX_HOST:$R/out/car_${c}_near.pkl $S/out/; echo "built $c"; done
