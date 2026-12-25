#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# j.sh car name "script args" "script args" ... : several Blender steps in one turn of the shared lock on the render machine; stops at the first failure. "rt ..." calls src/rt/go.sh
S=$APEX_WORK/fleet; $S/../.venv/bin/python -m py_compile $S/src/*.py $S/src/cars/$1.py || exit 1   # a typing error must not cost a turn in the queue
c=$1; n=$2; shift 2; { echo "set -o pipefail; cd ~/apex-render/fleet; export CAR=$c OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4"; for a in "$@"; do set -f; set -- $a; s=$1; shift; [ $s = rt ] && { echo "bash ~/apex-render/fleet/src/rt/go.sh $(printf "'%s' " "$@") || exit 1"; continue; }; echo "~/apex-render/blender/blender -b --python-exit-code 1 --python \$HOME/apex-render/fleet/$s -- $* 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^\$\|Rendered\|| render\|width .* line' || exit 1"; done; } > $S/src/job_$n.sh
rsync -a --exclude __pycache__ $S/src/ $APEX_HOST:apex-render/fleet/src/; rsync -a $S/tool/glyphs.py $APEX_HOST:apex-render/fleet/tool/
[ -n "$NOLAUNCH" ] || ssh -o BatchMode=yes $APEX_HOST "cd ~/apex-render/fleet; mkdir -p out; nohup bash -c '~/apex-render/run.sh bash \$HOME/apex-render/fleet/src/job_$n.sh > out/job_$n.log 2>&1; echo DONE >> out/job_$n.log' > /dev/null 2>&1 < /dev/null &"
