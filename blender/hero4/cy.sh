#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# cy.sh : copy the packed cars and scripts to the render machine
cd $APEX_WORK/hero4; rsync -a --delete --exclude __pycache__ src/ $APEX_HOST:apex-render/hero/r4/src/; rsync -a out/cyc_*.npz out/exact_*.npz out/pack/*.webp out/pack/*_near.glb $APEX_HOST:apex-render/hero/r4/out/
