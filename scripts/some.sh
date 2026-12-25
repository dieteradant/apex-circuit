#!/bin/zsh
# usage: some.sh track car car…  — solo AI laps in parallel, from one prebuilt bundle
O=${TMPDIR:-/tmp}/apex-sim; mkdir -p $O
npx esbuild scripts/lap.ts scripts/race.ts --bundle --platform=node --format=esm --outdir=$O --out-extension:.js=.mjs --log-level=error
t=$1; shift; [ -z "$1" ] && exit 0
printf '%s\n' $@ | xargs -P 4 -I{} node $O/lap.mjs {} $t | grep '\['
