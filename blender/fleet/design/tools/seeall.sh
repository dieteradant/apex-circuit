#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# seeall.sh out width shots id... : one after the other at lowest priority, then one sheet
cd $APEX_WORK/fleet/design; o=$1; w=$2; s=$3; shift 3; mkdir -p look/f
for i in "$@"; do nice -n 19 tools/py tools/see.py $i look/f/$i.jpg $s $w 2>look/f/$i.err || { echo "FAILED $i"; tail -2 look/f/$i.err; }; done
nice -n 19 tools/py ../mont.py look/$o.jpg ${C:-4} ${MW:-640} $(for i in "$@"; do echo look/f/$i.jpg; done)
