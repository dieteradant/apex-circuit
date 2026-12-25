#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# b.sh kind levels... : builds a car on this Mac (plain Python, one thread) through one.sh; two cars may be given as ostra+coupe
cd $APEX_WORK/hero4; k=$1; shift; mkdir -p out; for c in ${k//+/ }; do OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 HERO_PARAMS="{\"kind\":\"$c\"}" ../one.sh ../.venv/bin/python -u src/build.py $* > out/build_$c.log 2>&1; grep -v 'width .* line\|  cut [0-9]\|where \[' out/build_$c.log | cut -c1-${CUT:-1800} | tail -${TAIL:-14}; done
