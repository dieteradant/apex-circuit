#!/bin/bash
# many.sh <script.py> <jobs> <name …> : several people at once inside one place in the queue
s=$1; j=$2; shift 2; printf '%s\n' "$@" | xargs -P "$j" -I{} env BLENDER_USER_RESOURCES=$HOME/apex-render/people/cfg bash -c "~/apex-render/blender/blender -b -t 4 --python-exit-code 3 --python ~/apex-render/people/src/$s -- {} > ~/apex-render/people/out/log-$s-{}.txt 2>&1; grep -hE '^ok|FAILED|Error|line [0-9]+, in' ~/apex-render/people/out/log-$s-{}.txt | tail -5"
