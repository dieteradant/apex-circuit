#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# d.sh car levels... : light build (plain Python, no Blender, one thread, lowest priority), fetches the parts and prints the log
S=$APEX_WORK/fleet; c=$1; shift
ssh -o BatchMode=yes $APEX_HOST "mkdir -p ~/apex-render/fleet/out"; rsync -a --exclude __pycache__ $S/src/ $APEX_HOST:apex-render/fleet/src/
ssh -o BatchMode=yes $APEX_HOST "cd ~/apex-render/fleet; CAR=$c LOOSE=$LOOSE OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 timeout 1500 nice -n 19 ~/apex-render/blender/blender-5.3.1-linux-x64/5.3/python/bin/python3.13 -u src/build.py $* > out/build_$c.log 2>&1; grep -v 'width .* line\|  cut [0-9]\|where \[' out/build_$c.log | cut -c1-2600 | tail -${TAIL:-60}"
rsync -a $APEX_HOST:apex-render/fleet/out/"car_${c}_*.pkl" $S/out/ 2>/dev/null; true
