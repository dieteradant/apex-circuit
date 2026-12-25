#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# gs.sh <out dir> name=query … : sends the built site to the render machine, shoots it there under the shared lock, waits, fetches the pictures
S=$APEX_WORK/hero4; o=$1; shift; rsync -a --delete $S/site/ $APEX_HOST:apex-render/hero/r4/site/; rsync -a $S/src/rt/ $APEX_HOST:apex-render/hero/r4/src/rt/
printf "'%s' " "$@" > $S/out/gs_$o.args; rsync -a $S/out/gs_$o.args $APEX_HOST:apex-render/hero/r4/out/
ssh -o BatchMode=yes -o ServerAliveInterval=20 $APEX_HOST "export BENCH='$BENCH'; ~/apex-render/run.sh bash \$HOME/apex-render/hero/r4/src/rt/game.sh $o $(cat $S/out/gs_$o.args)" 2>&1 | cut -c1-300
mkdir -p $S/out/$o; rsync -a $APEX_HOST:apex-render/hero/r4/out/$o/ $S/out/$o/
