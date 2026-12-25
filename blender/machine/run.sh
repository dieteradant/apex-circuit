#!/bin/bash
# run.sh <command …> : any other heavy job on the render machine (Blender, compilers): shares the lock with shots.sh, lowest priority, 8 cores, at most 40 minutes
# this shell keeps the lock (fd 9) until the job has ended; the job itself does not inherit it
# cars go first: a job of the people folder that gets the lock gives it back as long as a car job is waiting
exec 9> ~/apex-render/lock; cd "${RUN_DIR:-$HOME/apex-render}"; export PATH=$HOME/.local/opt/node/bin:$PATH; flock 9
case "$*" in */people/*) while pgrep -f "^/bin/bash $HOME/apex-render/run.sh .*apex-render/(hero|fleet)" > /dev/null; do flock -u 9; sleep 15; flock 9; done;; esac
timeout -k 5 2400 nice -n 15 taskset -c 0-7 "$@" 9>&- & p=$!
trap "kill \$p 2>/dev/null; wait \$p; exit 143" TERM INT HUP
wait $p
