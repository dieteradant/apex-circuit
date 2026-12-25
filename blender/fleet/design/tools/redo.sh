#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
cd $APEX_WORK/fleet/design
for i in torvani-tempesta-v12 torvani-p5 wrenfield-wr-9 reinhalt-rl-2 zelenka-zp-1 norrvik-vidar daon-volta-lm reinhalt-r35 reinhalt-r50 zelenka-130-r; do nice -n 19 tools/py tools/see.py $i look/f/$i.jpg front34,rear34,side,front 400 2>look/f/$i.err || echo "FAILED $i"; done; echo done
