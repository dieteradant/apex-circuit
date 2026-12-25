#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# all drawings, blocks and lists again, one step after the other at lowest priority
cd $APEX_WORK/fleet/design/tools; for s in spec.py make.py lineup.py faces.py plan.py; do nice -n 19 ./py $s > ../look/${s%.py}.log 2>&1 || echo "FAILED $s"; done; echo finished
