#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"
# all.sh kind : build, test, bake, pack for the game
cd $APEX_WORK/hero4; for k in ${1//+/ }; do N=30 ./c.sh $k near mid far > out/c_$k.log 2>&1; (cd src; OMP_NUM_THREADS=1 ../../one.sh ../../.venv/bin/python -u pack.py $k > ../out/p_$k.log 2>&1); (cd game; ../../one.sh node_modules/.bin/tsx scripts/packHero.ts ../out/pack $k > ../out/g_$k.log 2>&1); done; echo done
