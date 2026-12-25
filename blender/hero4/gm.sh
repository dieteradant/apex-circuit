#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# gm.sh <out dir> name=query … : pictures of the built site in a headless browser on this Mac, one at a time through one.sh
$APEX_WORK/one.sh bash $APEX_WORK/hero4/gm_.sh "$@" 2>&1 | cut -c1-400
