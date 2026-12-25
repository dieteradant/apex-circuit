#!/bin/bash
# go.sh <out dir> name=query … : pictures of the exported files in a real-time renderer (three.js in headless Chromium); called through run.sh; server and browser end with it
cd ~/apex-render; export PATH=$HOME/.local/opt/node/bin:$PATH CHROME=$HOME/apex-render/chromium/chrome-linux64/chrome; o=$1; shift; port=$((5800+RANDOM%100)); node hero/r4/src/rt/serve.mjs $port & s=$!; trap 'kill $s 2>/dev/null' EXIT; sleep .6; timeout -k 5 900 node hero/r4/src/rt/shots.mjs $port hero/r4/out/$o --size 1920x1080 "$@"
