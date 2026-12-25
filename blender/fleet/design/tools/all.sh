#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# renders every block once (4 views), one after the other
cd $APEX_WORK/fleet/design; mkdir -p look/f
for f in cars/*.py; do i=$(basename $f .py); nice -n 19 tools/py tools/see.py $i look/f/$i.jpg front34,rear34,side,front 400 2>look/f/$i.err || echo "FAILED $i: $(tail -1 look/f/$i.err)"; done; echo done
