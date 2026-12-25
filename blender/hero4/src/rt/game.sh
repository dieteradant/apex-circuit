#!/bin/bash
# game.sh <out dir> name=query … : pictures of the game site in hero/r4/site; called through run.sh; server and browser end with it
cd ~/apex-render; export PATH=$HOME/.local/opt/node/bin:$PATH CHROME=$HOME/apex-render/chromium/chrome-linux64/chrome; o=$1; shift; port=$((5900+RANDOM%90)); node serve.mjs hero/r4/${SITE:-site} $port & s=$!; trap 'kill $s 2>/dev/null' EXIT; sleep .6; timeout -k 5 1500 node shots.mjs $port hero/r4/out/$o --size 1920x1080 $BENCH "$@"
