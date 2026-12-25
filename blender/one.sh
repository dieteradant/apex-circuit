#!/bin/zsh
: "${APEX_WORK:?see blender/README.md}"
# one.sh <command …> : runs one heavy program at a time for this whole session, at low priority; first waits up to 4 minutes for the machine to calm down; ends the program after 20 minutes or when this script is stopped
L=$APEX_WORK/one.lock
until mkdir $L 2>/dev/null; do p=$(cat $L/pid 2>/dev/null); if [[ -n $p ]] && ! kill -0 $p 2>/dev/null; then rm -f $L/pid; rmdir $L 2>/dev/null; fi; sleep 2; done
echo $$ > $L/pid; c=
finish() { trap - EXIT; [[ -n $c ]] && kill $c 2>/dev/null && wait $c 2>/dev/null; rm -f $L/pid; rmdir $L 2>/dev/null; }
trap 'finish; exit 143' TERM INT HUP; trap finish EXIT
load() { sysctl -n vm.loadavg | awk '{print int($2)}'; }
t=$SECONDS; while (( $(load) > 40 && SECONDS - t < 240 )); do sleep 10; done
echo "[one.sh] load $(load), waited $((SECONDS - t)) s"
nice -n 10 "$@" & c=$!; t=$SECONDS
while kill -0 $c 2>/dev/null; do (( SECONDS - t > 1200 )) && { echo "[one.sh] ended after 20 minutes"; kill $c; }; sleep 1; done
wait $c; r=$?; c=; exit $r
