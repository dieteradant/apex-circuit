#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# m.sh out scale sheet... : small montage of sheets, for looking
cd $APEX_WORK/fleet/design/sheets; o=$1; k=$2; shift 2; ../tools/py ../tools/mont.py ../look/$o.png $k $(printf '%s.png ' "$@")
