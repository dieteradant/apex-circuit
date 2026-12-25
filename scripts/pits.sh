#!/bin/zsh
# Usage: pits.sh [seeds] [mix] [jobs]  — calls the whole field in for tyres on all 16 layouts and checks the stops. mix: every other car only
O=$(mktemp -d); J=${3:-4}
npx esbuild scripts/pits.ts --bundle --platform=node --format=esm --outfile=$O/pits.mjs --log-level=error || exit 1
seq 0 $((J-1)) | xargs -P $J -I{} sh -c "node $O/pits.mjs {} $J ${1:-1} $2 > $O/{}.out"
sort $O/*.out; rm -rf $O
