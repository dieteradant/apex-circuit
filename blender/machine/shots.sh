#!/bin/bash
# shots.sh <version> <out> [shots.mjs options and jobs] : one job at a time on the render machine, low priority, 8 cores; server and browser end with it
cd ~/apex-render; export PATH=$HOME/.local/opt/node/bin:$PATH CHROME=$HOME/apex-render/chromium/chrome-linux64/chrome; v=$1; o=$2; shift 2
exec 9> lock; flock 9; port=$((5300 + RANDOM % 400)); node serve.mjs $v $port 9>&- & s=$!; trap 'kill $s 2>/dev/null' EXIT; trap 'exit 143' TERM INT HUP; sleep .5
echo "load $(cut -d' ' -f1-3 /proc/loadavg)"; timeout -k 5 1500 nice -n 10 taskset -c 0-7 node shots.mjs $port shots/$o "$@" 9>&-
