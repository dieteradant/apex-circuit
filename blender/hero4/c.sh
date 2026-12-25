#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# c.sh kind levels : build one car and run the automatic test on it
cd $APEX_WORK/hero4; TAIL=0 ./b.sh $1 ${@:2}; for c in ${1//+/ }; do grep -A2 "Traceback\|Error:\|NAN\|EMPTY\|TRIANGLES" out/build_$c.log | cut -c1-${CUT:-600}; ../one.sh ../.venv/bin/python src/check.py $c ${@:2} | grep -v one.sh | cut -c1-230 | head -${N:-40}; done
