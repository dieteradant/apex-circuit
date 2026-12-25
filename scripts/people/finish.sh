#!/bin/bash
# finish.sh : bakes the driver, the arms with the full glove and all people once more on the render machine, then puts the files into public/people. Never tried from start to end yet.
# Needs: APEX_HOST = ssh name of a machine with ~/apex-render/blender and ~/apex-render/people (see README.md in this folder). Run from the root of the repository.
set -e; : "${APEX_HOST:?ssh name of the render machine}"; S=scripts/people; O=${APEX_OUT:-people-out}; mkdir -p "$O"
rsync -a --exclude README.md $S/ "$APEX_HOST":apex-render/people/src/; ssh -o BatchMode=yes "$APEX_HOST" 'bash ~/apex-render/people/src/chain.sh driver'
rsync -a --include '*.json' --include '*.bin' --include '*.webp' --include 'far-*.png' --exclude '*' "$APEX_HOST":apex-render/people/work/ "$O"/
node scripts/packPeople.mjs "$O"; node scripts/packPeople.mjs "$O" driver
for k in colour surface; do cp "$O/people-$k.webp" public/people/$k.webp; cp "$O/arm-$k.webp" public/people/; done; cp "$O"/far-{colour,normal,mask}.webp public/people/
