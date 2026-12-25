#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# cj.sh name scene-arguments… : one Cycles job on the render machine through run.sh, then the pictures come back to out/cy
n=$1; shift; mkdir -p $APEX_WORK/hero4/out/cy
printf '#!/bin/bash\nHERO_OUT=$HOME/apex-render/hero/r4/out exec $HOME/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r4/src/scene.py -- %s\n' "$*" | ssh -o BatchMode=yes $APEX_HOST "cat > ~/apex-render/hero/r4/job_$n.sh; chmod +x ~/apex-render/hero/r4/job_$n.sh; ~/apex-render/run.sh ~/apex-render/hero/r4/job_$n.sh 2>&1" | grep -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render' | cut -c1-300 | tail -30
rsync -a "$APEX_HOST":'apex-render/hero/r4/out/*.png' $APEX_WORK/hero4/out/cy/
