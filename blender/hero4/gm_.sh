#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# inner part of gm.sh, runs inside one.sh
cd $APEX_WORK/hero4; o=$1; shift; port=$((6100+RANDOM%300)); node sv.mjs ${SITE:-site} $port & s=$!; trap 'kill $s 2>/dev/null' EXIT; sleep .6; node game/scripts/shots.mjs $port out/$o $BENCH --size ${SIZE:-1920x1080} "$@"
