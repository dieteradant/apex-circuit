#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# d.sh name args : light dry run (plain Python, no Blender, one thread, lowest priority), ends by itself
S=$APEX_WORK/hero4; n=$1; shift
ssh -o BatchMode=yes $APEX_HOST "mkdir -p ~/apex-render/hero/r4/out"; rsync -a --exclude __pycache__ $S/src/ $APEX_HOST:apex-render/hero/r4/src/; rsync -a --exclude __pycache__ $S/stub/ $APEX_HOST:apex-render/hero/r4/stub/
ssh -o BatchMode=yes $APEX_HOST "cd ~/apex-render/hero/r4; HERO_PARAMS='$HERO_PARAMS' DRY=$DRY OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 timeout 900 nice -n 19 ~/apex-render/blender/blender-5.3.1-linux-x64/5.3/python/bin/python3.13 -u $* > out/$n.log 2>&1; grep -v 'width .* line\|  cut [0-9]\|where \[' out/$n.log | cut -c1-2500 | tail -${TAIL:-40}"
rsync -a $APEX_HOST:apex-render/hero/r4/out/'dry_*.pkl' $S/out/ 2>/dev/null
