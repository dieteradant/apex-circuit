#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# g.sh name seconds : wait for a job (at most so long), show its log, fetch pictures and models
S=$APEX_WORK/fleet
ssh -o BatchMode=yes $APEX_HOST "for i in \$(seq 1 $2); do grep -q '^DONE' ~/apex-render/fleet/out/job_$1.log 2>/dev/null && break; sleep 1; done; tail -${TAIL:-30} ~/apex-render/fleet/out/job_$1.log | cut -c1-2500"
rsync -a --exclude '*.pkl' --exclude '*.npz' --exclude '*.so' $APEX_HOST:apex-render/fleet/out/ $S/out/
