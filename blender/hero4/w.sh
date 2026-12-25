#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# w.sh job out.jpg cols width pics... : wait for the job, fetch, make one sheet
cd $APEX_WORK/hero4; j=$1; o=$2; c=$3; w=$4; shift 4
until ssh -o BatchMode=yes $APEX_HOST "grep -q '^DONE' ~/apex-render/hero/r4/out/job_$j.log"; do sleep 6; done
TAIL=${TAIL:-1} ./g.sh $j 5 | cut -c1-700; [ -n "$1" ] && ../.venv/bin/python mont.py $o $c $w "$@"; true
